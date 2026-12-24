import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2903 (part of #2810, #2762): four "when you play" effects of the shipped decks that take or place a card from
// the discard pile, or place a ship at a mission. The titles and their texts are real, and the headquarters' names; every
// other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'federation', ...row });
const deckCard = (id: string) => card(id, { type: 'event', name: id, originalName: id }, { face: 'down' });
const deck = (n: number) => Array.from({ length: n }, (_, i) => deckCard(`d${i}`));
const hq = (id: string, name: string, title: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, title, missiontype: 'h' });
const planet = (i: number) => card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' });
const ship = (id: string, icons: string) => card(id, { type: 'ship', name: `invented ${id}`, originalName: `Invented ${id}`, icons });

const EARTH = hq('earth', 'Earth Home of Starfleet Command', 'Earth');
const BAJOR = hq('bajor', 'Bajor Gift of the Prophets', 'Bajor');
const EVENT = card('ev', { type: 'event', name: 'invented event', originalName: 'Invented Event' });
const INTERRUPT = card('int', { type: 'interrupt', name: 'invented interrupt', originalName: 'Invented Interrupt' });
const bajoran = (id: string) => personnel(id, `Invented Vedek ${id}`, { affiliation: 'bajoran' });

function table(
  hand: CardInstance[],
  opts: { discard?: CardInstance[]; ships?: CardInstance[]; score?: number; headquarters?: true } = {},
): TableState {
  return {
    ...initialTableState,
    score: opts.score ?? 0,
    hand,
    drawDeck: deck(8),
    discard: opts.discard ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: opts.headquarters && i === 0 ? EARTH : opts.headquarters && i === 1 ? BAJOR : planet(i),
      ships: i === 0 ? (opts.ships ?? []) : [],
      awayTeam: [],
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

const SULU = 'Hikaru Sulu Experienced Helmsman';
const RANJEN = "Ranjen Koral Student of B'hala";
const KIRA = 'Kira Nerys Lela';
const NUDAQ = "Nu'Daq Tenacious Rival";
const LOJAL = 'Lojal Investigative Ambassador';

describe('the "when you play" clauses of #2903', () => {
  it.each([
    [SULU, 'When you play this personnel, you may place your [TOS] ship at your mission.'],
    [RANJEN, 'When you play this personnel, you may take a card from your discard pile into hand.'],
    [KIRA, 'When you play this personnel, you may take a card from your discard pile into hand.'],
    [NUDAQ, 'When you play this personnel, you may discard a card from hand to take a card from your discard pile into hand.'],
    [
      LOJAL,
      'When you play this personnel, you may lose 5 points to take up to two [Baj] personnel from your discard pile and place them on your headquarters mission where they could be played.',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  describe(SULU, () => {
    const sulu = () => personnel('p', SULU, { icons: '[Stf][TOS][Pa]' });
    const played = () => play(table([sulu()], { ships: [ship('tos', '[tos]'), ship('tng', '[tng]')] }), 'p');

    it('a "may" place of a ship, which the play at cost -2 ignores', () => {
      expect(stages(SULU)).toEqual([{ step: 'place', may: true }]);
      expect(model(SULU).ignoredByCostChoice).toBe(true);
    });

    it('places the [TOS] ship at another mission, and refuses the [TNG] one', () => {
      const game = played();
      expect(pendingPlayEffectOf(game)?.name).toBe(SULU);
      const step = panelOf(game);
      expect(step).toMatchObject({ step: 'placeShip', shipText: 'your [TOS] ship', atText: 'your mission' });
      if (step?.step === 'placeShip') expect(ids(step.missions.map((m) => m.mission))).toEqual(['m1', 'm2', 'm3', 'm4']);
      expect(send(game, { type: 'effectStep', shipId: 'tng', missionIndex: 3 })).toBe(game);
      const done = send(game, { type: 'effectStep', shipId: 'tos', missionIndex: 3 });
      expect(ids(done.table.missions[3].ships)).toEqual(['tos']);
      expect(ids(done.table.missions[0].ships)).toEqual(['tng']);
      expect(done.table.turnTimed).toEqual(game.table.turnTimed);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });

    it('Skip moves no ship', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(ids(skipped.table.missions[0].ships)).toEqual(['tos', 'tng']);
      expect(pendingPlayEffectOf(skipped)).toBeNull();
    });
  });

  describe.each([RANJEN, KIRA])('%s', (title) => {
    const played = () => play(table([personnel('p', title, { affiliation: 'bajoran' })], { discard: [EVENT, INTERRUPT] }), 'p');

    it('a "may" take from the discard pile', () => {
      expect(stages(title)).toEqual([{ step: 'fromDiscard', may: true }]);
    });

    it('takes the picked card into hand, and no more than one', () => {
      const game = played();
      expect(send(game, { type: 'effectStep', ids: ['ev', 'int'] }).table.hand).toEqual([]);
      expect(panelOf(game)).toMatchObject({ task: 'Take a card from your discard pile into hand', count: 1 });
      const done = send(game, { type: 'effectStep', ids: ['int'] });
      expect(ids(done.table.hand)).toEqual(['int']);
      expect(ids(done.table.discard)).toEqual(['ev']);
      expect(done.table.score).toBe(0);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });

    it('Skip takes none', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(ids(skipped.table.discard)).toEqual(['ev', 'int']);
      expect(skipped.table.hand).toEqual([]);
    });
  });

  describe(NUDAQ, () => {
    const nudaq = () => personnel('p', NUDAQ, { affiliation: 'klingon' });
    const played = () => play(table([nudaq(), EVENT], { discard: [INTERRUPT] }), 'p');

    it('a "may" discard from hand, then the take', () => {
      expect(stages(NUDAQ)).toEqual([
        { step: 'discard', may: true },
        { step: 'fromDiscard', may: false },
      ]);
    });

    it('discards a card, then takes a card of the discard pile into hand', () => {
      const discarded = send(played(), { type: 'effectStep', ids: ['ev'] });
      expect(ids(discarded.table.discard)).toEqual(['int', 'ev']);
      const took = send(discarded, { type: 'effectStep', ids: ['int'] });
      expect(ids(took.table.hand)).toEqual(['int']);
      expect(ids(took.table.discard)).toEqual(['ev']);
      expect(pendingPlayEffectOf(took)).toBeNull();
    });

    it('the card the cost discarded may be the one taken', () => {
      const discarded = send(played(), { type: 'effectStep', ids: ['ev'] });
      const took = send(discarded, { type: 'effectStep', ids: ['ev'] });
      expect(ids(took.table.hand)).toEqual(['ev']);
      expect(ids(took.table.discard)).toEqual(['int']);
    });

    it('a declined "may" discards nothing and takes nothing', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(ids(skipped.table.hand)).toEqual(['ev']);
      expect(ids(skipped.table.discard)).toEqual(['int']);
      expect(pendingPlayEffectOf(skipped)).toBeNull();
    });
  });

  describe(LOJAL, () => {
    const lojal = () => personnel('p', LOJAL, { icons: '[Stf][DS9]', species: 'Vulcan' });
    const discard = [bajoran('b1'), EVENT, bajoran('b2'), bajoran('b3'), personnel('f1', 'Invented Ensign')];
    const played = (score = 10) => play(table([lojal()], { discard, score, headquarters: true }), 'p');

    it('a "may" loss of points, then the place', () => {
      expect(stages(LOJAL)).toEqual([
        { step: 'score', may: true },
        { step: 'atHeadquarters', may: false },
      ]);
    });

    it('with no points the condition is not met (Glossary › lose points, p. 17)', () => {
      expect(pendingPlayEffectOf(played(0))?.condition?.status).toBe('notMet');
      expect(pendingPlayEffectOf(played())?.condition?.status).toBe('met');
    });

    it('loses 5 points, then places two [Baj] personnel on Bajor, where they could be played, not on Earth', () => {
      const lost = send(played(), { type: 'effectStep' });
      expect(lost.table.score).toBe(5);
      const step = panelOf(lost);
      expect(step).toMatchObject({ step: 'orderCost', action: 'Place', count: 2, upTo: true });
      if (step?.step === 'orderCost') {
        expect(ids(step.cards)).toEqual(['b1', 'b2', 'b3']);
        expect(step.accepts?.([])).toBe(false);
        expect(step.accepts?.(['b1'])).toBe(true);
      }
      expect(send(lost, { type: 'effectStep', ids: ['b1', 'b2', 'b3'] })).toBe(lost);
      expect(send(lost, { type: 'effectStep', ids: ['f1'] })).toBe(lost);
      const placed = send(lost, { type: 'effectStep', ids: ['b1', 'b3'] });
      expect(ids(placed.table.missions[1].awayTeam)).toEqual(['b1', 'b3']);
      expect(placed.table.missions[0].awayTeam).toEqual([]);
      expect(ids(placed.table.discard)).toEqual(['ev', 'b2', 'f1']);
      expect(placed.table.turnTimed).toEqual(lost.table.turnTimed);
      expect(pendingPlayEffectOf(placed)).toBeNull();
    });

    it('places one', () => {
      const lost = send(played(), { type: 'effectStep' });
      expect(ids(send(lost, { type: 'effectStep', ids: ['b2'] }).table.missions[1].awayTeam)).toEqual(['b2']);
    });

    it('with 3 points the loss stops at 0, and the place happens all the same', () => {
      const lost = send(played(3), { type: 'effectStep' });
      expect(lost.table.score).toBe(0);
      expect(ids(send(lost, { type: 'effectStep', ids: ['b1'] }).table.missions[1].awayTeam)).toEqual(['b1']);
    });

    it('a declined "may" loses no points and places nothing', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(skipped.table.score).toBe(10);
      expect(ids(skipped.table.discard)).toEqual(ids(discard));
      expect(pendingPlayEffectOf(skipped)).toBeNull();
    });

    it('with no headquarters where a [Baj] personnel could be played, offers none', () => {
      const noBajor = table([lojal()], { discard, score: 10 });
      noBajor.missions[0] = { ...noBajor.missions[0], mission: EARTH };
      const lost = send(play(noBajor, 'p'), { type: 'effectStep' });
      expect(panelOf(lost)).toMatchObject({ step: 'orderCost', cards: [] });
    });
  });
});
