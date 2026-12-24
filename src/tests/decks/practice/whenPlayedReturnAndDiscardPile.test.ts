import { initialTableState, CardInstance, TableState, MISSION_SLOTS, tableReducer } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { turnCharges } from '../../../app/decks/practice/game/record/facts';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2910 (3b-2 of #2811, part of #2762): four "when you play" effects of the shipped decks: a card from the discard
// pile aboard a Temporal ship, a card from the discard pile on top of the deck for the discard of the top card, the
// played card's own attributes, and a return of a personnel to the hand. The titles and their texts are real; every
// other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'federation',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const deckCard = (id: string) => card(id, { type: 'event', name: id, originalName: id }, { face: 'down' });
const deck = (n: number) => Array.from({ length: n }, (_, i) => deckCard(`d${i}`));
const planet = (i: number) => card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' });
const ship = (id: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'ship', name: `invented ${id}`, originalName: `Invented ${id}`, affiliation: 'federation', ...row }, { crew: [] });
const EVENT = card('ev', { type: 'event', name: 'invented event', originalName: 'Invented Event' });
const INTERRUPT = card('int', { type: 'interrupt', name: 'invented interrupt', originalName: 'Invented Interrupt' });

function table(
  hand: CardInstance[],
  opts: { discard?: CardInstance[]; ships?: CardInstance[]; awayTeam?: CardInstance[]; drawDeck?: CardInstance[] } = {},
): TableState {
  return {
    ...initialTableState,
    hand,
    drawDeck: opts.drawDeck ?? deck(4),
    discard: opts.discard ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: planet(i),
      ships: i === 0 ? (opts.ships ?? []) : [],
      awayTeam: i === 2 ? (opts.awayTeam ?? []) : [],
      underMission: [],
    })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 2, pile: 'awayTeam' } as const;
const play = (t: TableState, id: string): GameState => send(initialGameState(t), { type: 'move', id, to: AWAY_TEAM });
const model = (name: string): PlayModel => playModelOf(name)!;
const stages = (name: string) => playStagesOf(model(name)).map((s) => ({ step: recordStepName(s.lead), may: s.may }));
const panelOf = (game: GameState) =>
  renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  ).result.current.playedStep;
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const timed = (game: GameState) => (game.table.turnTimed ?? []).map((t) => [t.targetId, t.changes]);

const JUEL = 'Juel Ducane Above Reproach';
const OCETT = 'Ocett Dogged Rival';
const KORAL = 'Koral Dour Smuggler';
const DECKER = 'Willard Decker Recommended Replacement';

describe('the "when you play" clauses of #2910', () => {
  it.each([
    [
      JUEL,
      'When you play this personnel, you may take a [Fed] personnel from your discard pile and place him or her aboard your Temporal ship.',
    ],
    [
      OCETT,
      'When you play this personnel, you may discard the top card of your deck to place any other card from your discard pile on top of your deck.',
    ],
    [KORAL, 'When you play this personnel, he is attributes +2 until the end of this turn.'],
    [DECKER, "When you play this personnel, return your [TOS] personnel who has a cost of 4 or more to his or her owner's hand."],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  describe(JUEL, () => {
    const juel = () => personnel('p', JUEL, { icons: '[Cmd][Fut]', cost: '4' });
    const fed = personnel('f1', 'Invented Ensign');
    const klingon = personnel('k1', 'Invented Warrior', { affiliation: 'klingon' });
    const temporal = () => ship('wells', { keywords: 'Temporal.' });
    const played = (ships: CardInstance[]) => play(table([juel()], { discard: [klingon, EVENT, fed], ships }), 'p');

    it('a "may" place from the discard pile aboard a ship', () => {
      expect(stages(JUEL)).toEqual([{ step: 'atHeadquarters', may: true }]);
    });

    it('places the picked [Fed] personnel aboard the Temporal ship, and refuses another card', () => {
      const game = played([ship('plain'), temporal()]);
      const step = panelOf(game);
      expect(step).toMatchObject({
        step: 'orderCost',
        task: 'Take a [Fed] personnel from your discard pile and place it aboard your Temporal ship',
        count: 1,
      });
      if (step?.step === 'orderCost') expect(ids(step.cards)).toEqual(['f1']);
      expect(send(game, { type: 'effectStep', ids: ['k1'] })).toBe(game);
      const placed = send(game, { type: 'effectStep', ids: ['f1'] });
      expect(ids(placed.table.missions[0].ships[1].crew ?? [])).toEqual(['f1']);
      expect(placed.table.missions[0].ships[0].crew).toEqual([]);
      expect(ids(placed.table.discard)).toEqual(['k1', 'ev']);
      expect(pendingPlayEffectOf(placed)).toBeNull();
      expect(logEntryText(placed.log.at(-1)!)).toContain('placed Invented Ensign from the discard pile aboard Invented wells');
    });

    it('a declined "may" places nothing', () => {
      const skipped = send(played([temporal()]), { type: 'effectSkip' });
      expect(ids(skipped.table.discard)).toEqual(['k1', 'ev', 'f1']);
      expect(skipped.table.missions[0].ships[0].crew).toEqual([]);
      expect(pendingPlayEffectOf(skipped)).toBeNull();
    });

    it('with no Temporal ship, offers no personnel and has no effect', () => {
      const game = played([ship('plain')]);
      expect(panelOf(game)).toMatchObject({ step: 'orderCost', cards: [], count: 0 });
      expect(send(game, { type: 'effectStep', ids: ['f1'] })).toBe(game);
      const done = send(game, { type: 'effectStep', ids: [] });
      expect(ids(done.table.discard)).toEqual(['k1', 'ev', 'f1']);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });
  });

  describe(OCETT, () => {
    const ocett = () => personnel('p', OCETT, { affiliation: 'cardassian', cost: '3' });
    const played = (drawDeck = deck(4)) => play(table([ocett()], { discard: [EVENT, INTERRUPT], drawDeck }), 'p');
    const topOf = (game: GameState) => game.table.drawDeck[0]?.id;

    it('a "may" discard of the top card, then the place', () => {
      expect(stages(OCETT)).toEqual([
        { step: 'discard', may: true },
        { step: 'fromDiscard', may: false },
      ]);
    });

    it('discards the top card, then places another card of the discard pile on top, never the discarded one', () => {
      const game = played();
      const top = topOf(game)!;
      const discarded = send(game, { type: 'effectStep' });
      expect(ids(discarded.table.discard)).toEqual(['ev', 'int', top]);
      expect(discarded.table.drawDeck).toHaveLength(3);
      const step = panelOf(discarded);
      expect(step).toMatchObject({ step: 'orderCost', action: 'Place', count: 1 });
      if (step?.step === 'orderCost') expect(ids(step.cards)).toEqual(['ev', 'int']);
      expect(send(discarded, { type: 'effectStep', ids: [top] })).toBe(discarded);
      expect(send(discarded, { type: 'effectStep', ids: [] })).toBe(discarded);
      const placed = send(discarded, { type: 'effectStep', ids: ['int'] });
      expect(topOf(placed)).toBe('int');
      expect(ids(placed.table.discard)).toEqual(['ev', top]);
      expect(pendingPlayEffectOf(placed)).toBeNull();
    });

    it('with only the discarded card in the discard pile, places none', () => {
      const game = play(table([ocett()], { drawDeck: deck(2) }), 'p');
      const discarded = send(game, { type: 'effectStep' });
      expect(panelOf(discarded)).toMatchObject({ step: 'orderCost', cards: [] });
      const done = send(discarded, { type: 'effectStep', ids: [] });
      expect(done.table.discard).toHaveLength(1);
      expect(done.table.drawDeck).toHaveLength(1);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });

    it('a declined "may" discards nothing and places nothing', () => {
      const game = played();
      const skipped = send(game, { type: 'effectSkip' });
      expect(ids(skipped.table.drawDeck)).toEqual(ids(game.table.drawDeck));
      expect(ids(skipped.table.discard)).toEqual(['ev', 'int']);
      expect(pendingPlayEffectOf(skipped)).toBeNull();
    });

    it('with an empty deck the cost cannot be paid', () => {
      const game = played([]);
      expect(send(game, { type: 'effectStep' })).toBe(game);
    });
  });

  describe(KORAL, () => {
    const koral = () => personnel('p', KORAL, { affiliation: 'klingon', title: 'Koral' });
    const other = personnel('o1', 'Invented Officer', { affiliation: 'klingon' });
    const played = () => play(table([koral()], { awayTeam: [other] }), 'p');

    it('a modify of the played card, no "may"', () => {
      expect(stages(KORAL)).toEqual([{ step: 'modify', may: false }]);
    });

    it('makes Koral, and no other personnel, attributes +2 until the next turn', () => {
      const game = played();
      expect(panelOf(game)).toMatchObject({ step: 'orderCost', task: 'This personnel is attributes +2 until the end of this turn' });
      const ran = send(game, { type: 'effectStep' });
      expect(timed(ran)).toEqual([['p', { integrity: 2, cunning: 2, strength: 2 }]]);
      expect(pendingPlayEffectOf(ran)).toBeNull();
      expect({ ...ran, table: tableReducer(ran.table, { type: 'nextTurn' }) }.table.turnTimed ?? []).toEqual([]);
    });
  });

  describe(DECKER, () => {
    const decker = () => personnel('p', DECKER, { icons: '[Cmd][TOS][Pa]', cost: '4' });
    const tos5 = personnel('t5', 'Invented Commander', { icons: '[TOS]', cost: '5' });
    const tos3 = personnel('t3', 'Invented Ensign', { icons: '[TOS]', cost: '3' });
    const tng5 = personnel('n5', 'Invented Captain', { icons: '[TNG]', cost: '5' });

    it('a return, no "may", which the play at cost -1 ignores', () => {
      expect(stages(DECKER)).toEqual([{ step: 'return', may: false }]);
      expect(model(DECKER).ignoredByCostChoice).toBe(true);
    });

    it('returns the picked [TOS] personnel of cost 4 or more, and refuses another', () => {
      const game = play(table([decker(), EVENT], { awayTeam: [tos5, tos3, tng5] }), 'p');
      const step = panelOf(game);
      expect(step).toMatchObject({
        step: 'orderCost',
        task: "Return your [TOS] personnel who has a cost of 4 or more to his or her owner's hand",
        count: 1,
      });
      if (step?.step === 'orderCost') expect(ids(step.cards).sort()).toEqual(['p', 't5']);
      expect(send(game, { type: 'effectStep', ids: ['t3'] })).toBe(game);
      expect(send(game, { type: 'effectStep', ids: [] })).toBe(game);
      expect(send(game, { type: 'effectSkip' })).toBe(game);
      const returned = send(game, { type: 'effectStep', ids: ['t5'] });
      expect(ids(returned.table.hand)).toEqual(['ev', 't5']);
      expect(ids(returned.table.missions[2].awayTeam)).toEqual(['t3', 'n5', 'p']);
      expect(pendingPlayEffectOf(returned)).toBeNull();
    });

    it('returns himself when he is the only candidate', () => {
      const game = play(table([decker(), EVENT], { awayTeam: [tos3] }), 'p');
      const step = panelOf(game);
      if (step?.step === 'orderCost') expect(ids(step.cards)).toEqual(['p']);
      const returned = send(game, { type: 'effectStep', ids: ['p'] });
      expect(ids(returned.table.hand)).toEqual(['ev', 'p']);
      expect(ids(returned.table.missions[2].awayTeam)).toEqual(['t3']);
      expect(pendingPlayEffectOf(returned)).toBeNull();
    });

    it('the taken cost choice skips the return', () => {
      const game = play(table([decker(), EVENT], { awayTeam: [tos5] }), 'p');
      expect(pendingPlayEffectOf(game)?.name).toBe(DECKER);
      const [charge] = turnCharges(game.log, 1);
      expect(charge.source?.choice?.cost).toBe(3);
      const chosen = send(game, { type: 'correctCharge', target: charge.target, cost: charge.source!.choice!.cost!, source: DECKER });
      expect(pendingPlayEffectOf(chosen)).toBeNull();
      expect(ids(chosen.table.missions[2].awayTeam)).toEqual(['t5', 'p']);
    });
  });
});
