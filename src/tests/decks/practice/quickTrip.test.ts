// Issue #2640 (17b-3 of #2361): Quick Trip, an interrupt of three orders, "Order - Begin your Discard Excess Cards
// segment (you may keep any number of cards in hand). Order - Flip a dilemma pile. Order - Shuffle any player's deck."
// Its use plays it from the hand: "You may execute only one order at a time. This includes playing interrupts"
// (Rulebook v4, 2. Execute Orders, p. 10). Discard Excess Cards (p. 13): "If you have more than seven cards in your hand,
// you must choose and discard cards until you have only seven." Quick Trip is the real card; the other cards are invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { isEffectStepRecord } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  handLimitOf,
  initialTableState,
  MISSION_SLOTS,
  nextSegmentOf,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { orderModelsOf } from '../../../lib/orderModels';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, row: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '1', type, name: id, originalName: id, gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const QUICK_TRIP = card('qt', 'interrupt', {
  name: 'quick trip',
  originalName: 'Quick Trip',
  keywords: 'Temporal.',
  cost: '0',
  gametext:
    "Order - Begin your Discard Excess Cards segment (you may keep any number of cards in hand). Order - Flip a dilemma pile. Order - Shuffle any player's deck.",
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

const table = (over: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: card(`m${i}`, 'mission', { name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' }),
    ships: [],
    awayTeam: [],
    underMission: [],
  })),
  ...over,
});
const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offered = (game: GameState) =>
  availableOrdersOf(game)
    .filter((o) => o.instance.id === 'qt')
    .map((o) => o.model.index);
const use = (game: GameState, order: number) => dispatch(dispatch(game, { type: 'useOrder', id: 'qt', order }), { type: 'effectStep' });

describe('Quick Trip (#2640): its three orders', () => {
  it('models three orders with no cost', () => {
    const models = orderModelsOf('Quick Trip');
    expect(models.map((m) => [m.text, m.cost, m.steps])).toEqual([
      [
        'Begin your Discard Excess Cards segment (you may keep any number of cards in hand).',
        [],
        [{ kind: 'beginSegment', segment: 'discard', handLimit: 'any' }],
      ],
      ['Flip a dilemma pile.', [], [{ kind: 'flipPile', pile: 'dilemmaPile' }]],
      ["Shuffle any player's deck.", [], [{ kind: 'shuffle' }]],
    ]);
  });

  it('is offered from the hand in the orders segment only', () => {
    expect(offered(initialGameState(table({ hand: [QUICK_TRIP] })))).toEqual([0, 1, 2]);
    expect(offered(initialGameState(table({ hand: [QUICK_TRIP], segment: 'playAndDraw' })))).toEqual([]);
  });
});

describe('Quick Trip (#2640): "Order - Begin your Discard Excess Cards segment (you may keep any number of cards in hand)."', () => {
  const hand = Array.from({ length: 9 }, (_, i) => card(`h${i}`, 'event'));
  const start = () => initialGameState(table({ hand: [QUICK_TRIP, ...hand] }));

  it('begins the discard segment, keeps the nine cards of the hand, and plays the interrupt to the discard pile', () => {
    const done = use(start(), 0);
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.segment).toBe('discard');
    expect(done.table.handLimit).toBe('any');
    expect(ids(done.table.hand)).toEqual(ids(hand));
    expect(ids(done.table.discard)).toEqual(['qt']);
    expect(logEntryText(done.log[0])).toMatch(
      /^Used Quick Trip's order: began the Discard Excess Cards segment, keeping any number of cards in hand/,
    );
  });

  it('asks for no excess, and the next segment is the next turn, which has the hand limit of seven again', () => {
    const done = use(start(), 0);
    expect(Math.max(0, done.table.hand.length - handLimitOf(done.table))).toBe(0);
    expect(nextSegmentOf(done.table)).toBe('nextTurn');
    const next = dispatch(done, { type: 'advanceSegment' });
    expect(next.table.turn).toBe(done.table.turn + 1);
    expect(next.table.handLimit).toBeUndefined();
    expect(handLimitOf(next.table)).toBe(7);
  });

  it('keeps a record that a saved log loads', () => {
    expect(isEffectStepRecord({ step: 'beginSegment', segment: 'discard', handLimit: 'any' })).toBe(true);
    expect(isEffectStepRecord({ step: 'beginSegment', segment: 'orders' })).toBe(false);
    expect(isEffectStepRecord({ step: 'flipPile', count: 3 })).toBe(true);
  });
});

describe('Quick Trip (#2640): "Order - Flip a dilemma pile."', () => {
  const pile = ['d1', 'd2', 'd3'].map((id) => ({ ...card(id, 'dilemma'), face: 'down' as const }));

  it('turns the dilemma pile over in a game of one player, the bottom card on top, face down', () => {
    // A dilemma sent to the bottom face up (#987): "Cards that were face up on the bottom of your dilemma pile become
    // face down on the top." (Temporal Incursion).
    const faceUpBottom = [...pile.slice(0, 2), { ...pile[2], face: 'up' as const }];
    const done = use(initialGameState(table({ hand: [QUICK_TRIP], dilemmaPile: faceUpBottom })), 1);
    expect(ids(done.table.dilemmaPile)).toEqual(['d3', 'd2', 'd1']);
    expect(done.table.dilemmaPile.map((c) => c.face)).toEqual(['down', 'down', 'down']);
    expect(ids(done.table.discard)).toEqual(['qt']);
    expect(logEntryText(done.log[0])).toMatch(/^Used Quick Trip's order: flipped the dilemma pile over \(3 cards\)/);
  });

  it('is offered in a bot game, where the pile is the bot’s, and flips it', () => {
    const start = initialGameState(table({ hand: [QUICK_TRIP], dilemmaPile: pile, opponent: 'bot' }));
    expect(offered(start)).toEqual([0, 1, 2]);
    expect(ids(use(start, 1).table.dilemmaPile)).toEqual(['d3', 'd2', 'd1']);
  });
});

describe('Quick Trip (#2640): "Order - Shuffle any player\'s deck."', () => {
  it("shuffles the player's own deck", () => {
    const deck = ['c1', 'c2', 'c3', 'c4'].map((id) => card(id, 'event'));
    const start = initialGameState(table({ hand: [QUICK_TRIP], drawDeck: deck }));
    const used = dispatch(start, { type: 'useOrder', id: 'qt', order: 2 });
    const done = gameReducer(used, { type: 'effectStep', order: ['c4', 'c2', 'c3', 'c1'] });
    expect(ids(done.table.drawDeck)).toEqual(['c4', 'c2', 'c3', 'c1']);
    expect(ids(done.table.discard)).toEqual(['qt']);
  });
});

describe('Quick Trip (#2640): the resolving panel', () => {
  it('confirms an order with no input, and its Continue runs the flip', () => {
    const pile = ['d1', 'd2', 'd3'].map((id) => ({ ...card(id, 'dilemma'), face: 'down' as const }));
    const used = dispatch(initialGameState(table({ hand: [QUICK_TRIP], dilemmaPile: pile })), { type: 'useOrder', id: 'qt', order: 1 });
    const sent = jest.fn();
    const { result } = renderHook(() =>
      useEffectStages({
        table: used.table,
        game: used,
        data: [],
        dispatch: sent,
        nameCardOptionsOf: () => ({ what: '', titles: [] }),
        setOpenHand: jest.fn(),
      }),
    );
    const step = result.current.orderStep;
    expect(step).toMatchObject({ step: 'orderCost', task: 'Flip a dilemma pile.', action: 'Continue', noPick: true });
    if (step?.step !== 'orderCost') throw new Error('no confirm');
    step.onPay([]);
    const done = dispatch(used, sent.mock.calls[0][0]);
    expect(ids(done.table.dilemmaPile)).toEqual(['d3', 'd2', 'd1']);
    expect(pendingOrderOf(done)).toBeNull();
  });
});
