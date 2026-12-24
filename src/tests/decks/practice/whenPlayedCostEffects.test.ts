import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { downloadTakes, playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2872 (part of #2786, #2761): four "when you play" effects of the shipped decks whose discard or take is the cost
// of the effect after it. The titles and their texts are real; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'non-aligned', ...row });
const deckCard = (id: string) => card(id, { type: 'event', name: id, originalName: id }, { face: 'down' });
const mission = (i: number) => card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' });
const deck = (n: number) => Array.from({ length: n }, (_, i) => deckCard(`d${i}`));

const EVENT = card('ev', { type: 'event', name: 'invented event', originalName: 'Invented Event' });
const PERSONNEL = personnel('hp', 'Invented Hand Personnel');
const SHIP = card('ship', { type: 'ship', name: 'invented cruiser', originalName: 'Invented Cruiser' });

function table(
  hand: CardInstance[],
  opts: { awayTeam?: CardInstance[]; drawDeck?: CardInstance[]; discard?: CardInstance[]; ship?: true } = {},
): TableState {
  return {
    ...initialTableState,
    hand,
    drawDeck: opts.drawDeck ?? deck(8),
    discard: opts.discard ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: mission(i),
      ships: opts.ship && i === 0 ? [SHIP] : [],
      awayTeam: i === 0 ? (opts.awayTeam ?? []) : [],
      underMission: [],
    })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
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
const conditionOf = (game: GameState) => pendingPlayEffectOf(game)?.condition?.status;
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

const BROCA = 'Broca "Leader" of the Cardassian Union';
const cardassian = (id: string) => personnel(id, `Invented Cardassian ${id}`, { affiliation: 'cardassian' });

describe('the "when you play" costs of #2872', () => {
  it.each([
    [
      BROCA,
      'When you play this personnel, if you command three [Car] personnel, you may discard the top six cards of your deck to score 5 points.',
    ],
    ['Toq', 'When you play this personnel, if you command a unique [Rom] Klingon, you may discard a card from hand to draw two cards.'],
    ['Trellium-D', 'When you play this equipment, discard a non-personnel card from hand to draw two cards.'],
    [
      'Ilia Probing Simulacrum',
      'When you play this personnel, if you command three [Pa] Androids, you may shuffle two personnel from your discard pile into your deck.',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  describe('Broca "Leader" of the Cardassian Union', () => {
    const broca = () => personnel('p', BROCA, { affiliation: 'cardassian' });
    const played = (drawDeck = deck(8), others = [cardassian('c1'), cardassian('c2')]) =>
      play(table([broca()], { drawDeck, awayTeam: others }), 'p');

    it('a "may" discard of the top six, then the score', () => {
      expect(stages(BROCA)).toEqual([
        { step: 'discard', may: true },
        { step: 'score', may: false },
      ]);
    });

    it('the panel offers the discard', () => {
      expect(panelOf(played())).toMatchObject({
        step: 'orderCost',
        task: 'Discard the top 6 cards of your deck',
        action: 'Discard',
        noPick: true,
      });
    });

    it('the condition counts Broca and two other [Car] personnel', () => {
      expect(conditionOf(played())).toBe('met');
      expect(conditionOf(played(deck(8), [cardassian('c1')]))).toBe('notMet');
    });

    it('discards the top six cards, then scores 5 points', () => {
      const discarded = send(played(), { type: 'effectStep' });
      expect(ids(discarded.table.discard)).toEqual(['d0', 'd1', 'd2', 'd3', 'd4', 'd5']);
      expect(ids(discarded.table.drawDeck)).toEqual(['d6', 'd7']);
      const scored = send(discarded, { type: 'effectStep' });
      expect(scored.table.score).toBe(5);
      expect(pendingPlayEffectOf(scored)).toBeNull();
    });

    it('with five cards in the deck the cost cannot be paid: nothing is discarded, and Skip scores nothing', () => {
      const game = played(deck(5));
      const refused = send(game, { type: 'effectStep' });
      expect(ids(refused.table.drawDeck)).toEqual(ids(deck(5)));
      expect(refused.table.discard).toEqual([]);
      const step = panelOf(game);
      expect(step?.step === 'orderCost' && step.accepts?.([])).toBe(false);
      const skipped = send(game, { type: 'effectSkip' });
      expect(skipped.table.score).toBe(0);
      expect(pendingPlayEffectOf(skipped)).toBeNull();
    });
  });

  describe('Toq', () => {
    const klingon = (unique: string) => personnel('k', 'Invented Romulan Klingon', { affiliation: 'romulan', species: 'Klingon', unique });
    const toq = () => personnel('p', 'Toq', { affiliation: 'romulan', species: 'Klingon', unique: 'N' });

    it('a "may" discard from hand, then the draw', () => {
      expect(stages('Toq')).toEqual([{ step: 'discard', may: true }]);
    });

    it('needs a unique [Rom] Klingon, which Toq is not', () => {
      expect(conditionOf(play(table([toq(), EVENT]), 'p'))).toBe('notMet');
      expect(conditionOf(play(table([toq(), EVENT], { awayTeam: [klingon('N')] }), 'p'))).toBe('notMet');
      expect(conditionOf(play(table([toq(), EVENT], { awayTeam: [klingon('Y')] }), 'p'))).toBe('met');
    });

    it('discards the picked card, then draws two', () => {
      const game = play(table([toq(), EVENT], { awayTeam: [klingon('Y')] }), 'p');
      const done = send(game, { type: 'effectStep', ids: ['ev'] });
      expect(ids(done.table.discard)).toEqual(['ev']);
      expect(ids(done.table.hand)).toEqual(['d0', 'd1']);
    });
  });

  describe('Trellium-D', () => {
    const trellium = () => card('t', { type: 'equipment', name: 'trellium-d', originalName: 'Trellium-D' });
    const played = (hand: CardInstance[]) =>
      send(initialGameState(table([trellium(), ...hand], { ship: true })), {
        type: 'move',
        id: 't',
        to: { zone: 'crew', shipId: 'ship' },
      });

    it('a discard that is no "may", then the draw', () => {
      expect(stages('Trellium-D')).toEqual([{ step: 'discard', may: false }]);
    });

    it('the panel offers the discard', () => {
      const step = panelOf(played([EVENT, PERSONNEL]));
      expect(step).toMatchObject({ step: 'discardDraw', draw: 2 });
      // Only the non-personnel card is listed.
      if (step?.step === 'discardDraw') expect(ids(step.hand)).toEqual(['ev']);
    });

    it('a non-personnel card only', () => {
      const of = model('Trellium-D').steps[0];
      const test = of.kind === 'discard' && of.of.kind === 'fromHand' ? of.of.test! : [];
      expect(downloadTakes({ test }, EVENT.card)).toBe(true);
      expect(downloadTakes({ test }, PERSONNEL.card)).toBe(false);
    });

    it('played aboard a ship, it discards an event and draws two', () => {
      const game = played([EVENT, PERSONNEL]);
      expect(pendingPlayEffectOf(game)?.name).toBe('Trellium-D');
      const personnelRefused = send(game, { type: 'effectStep', ids: ['hp'] });
      expect(ids(personnelRefused.table.discard)).toEqual([]);
      const done = send(game, { type: 'effectStep', ids: ['ev'] });
      expect(ids(done.table.discard)).toEqual(['ev']);
      expect(ids(done.table.hand)).toEqual(['hp', 'd0', 'd1']);
    });

    it('with only personnel in hand nothing is discarded and nothing is drawn', () => {
      const game = played([PERSONNEL]);
      const refused = send(game, { type: 'effectStep', ids: [] });
      expect(ids(refused.table.hand)).toEqual(['hp']);
      expect(refused.table.discard).toEqual([]);
      // The panel lists no card and says why, and Done ends the effect.
      expect(panelOf(game)).toMatchObject({ step: 'discardDraw', hand: [], handHeld: true });
      const ended = send(game, { type: 'effectSkip' });
      expect(pendingPlayEffectOf(ended)).toBeNull();
      expect(ids(ended.table.hand)).toEqual(['hp']);
    });

    it('with a card to discard, the effect that is no "may" cannot be skipped', () => {
      const game = played([EVENT, PERSONNEL]);
      expect(send(game, { type: 'effectSkip' })).toBe(game);
    });
  });

  describe('Ilia Probing Simulacrum', () => {
    const ILIA = 'Ilia Probing Simulacrum';
    const android = (id: string) => personnel(id, `Invented Android ${id}`, { species: 'Android', icons: '[Stf][Pa]' });
    const ilia = () => personnel('p', ILIA, { species: 'Android', icons: '[Stf][Pa]' });
    const discarded = [
      personnel('x1', 'Invented Dead One'),
      EVENT,
      personnel('x2', 'Invented Dead Two'),
      personnel('x3', 'Invented Three'),
    ];
    const played = (discard = discarded) => play(table([ilia()], { awayTeam: [android('a1'), android('a2')], discard }), 'p');

    it('a "may" take with the shuffle after it', () => {
      expect(stages(ILIA)).toEqual([{ step: 'fromDiscard', may: true }]);
    });

    it('the panel offers the take', () => {
      expect(panelOf(played())).toMatchObject({
        step: 'orderCost',
        task: 'Take 2 personnel from your discard pile into your deck',
        action: 'Take',
      });
      const step = panelOf(played());
      if (step?.step === 'orderCost') {
        expect(ids(step.cards)).toEqual(['x1', 'x2', 'x3']);
        expect(step.accepts?.(['x1'])).toBe(false);
        expect(step.accepts?.(['x1', 'x2'])).toBe(true);
      }
    });

    it('the condition counts three [Pa] Androids', () => {
      expect(conditionOf(played())).toBe('met');
      expect(conditionOf(play(table([ilia()], { awayTeam: [android('a1')] }), 'p'))).toBe('notMet');
    });

    it('shuffles exactly two personnel of the discard pile into the deck', () => {
      const game = played();
      expect(ids(send(game, { type: 'effectStep', ids: ['x1'] }).table.discard)).toEqual(ids(discarded));
      expect(ids(send(game, { type: 'effectStep', ids: ['x1', 'ev'] }).table.discard)).toEqual(ids(discarded));
      const done = send(game, { type: 'effectStep', ids: ['x1', 'x2'] });
      expect(ids(done.table.discard)).toEqual(['ev', 'x3']);
      expect(ids(done.table.drawDeck).sort()).toEqual([...ids(deck(8)), 'x1', 'x2'].sort());
      expect(pendingPlayEffectOf(done)).toBeNull();
    });

    it('with one personnel in the discard pile, that one', () => {
      const done = send(played([EVENT, personnel('x1', 'Invented Dead One')]), { type: 'effectStep', ids: ['x1'] });
      expect(ids(done.table.discard)).toEqual(['ev']);
      expect(done.table.drawDeck).toHaveLength(9);
    });

    it('Skip takes none', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(ids(skipped.table.discard)).toEqual(ids(discarded));
      expect(pendingPlayEffectOf(skipped)).toBeNull();
    });
  });
});
