// Issue #2553 (part 1 of #2472). Rule of Acquisition #76, "To play this event, you must command three [Fer] personnel.
// Plays in your core. Order - Return a Rule to its owner's hand.": the effect verb return, of one event in play with the
// keyword Rule, the order's own card among them. Optimism, "Order - Place a card from hand on the bottom of your deck.
// Order - Shuffle your dilemma pile. Order - Discard a card from hand that has the same title as a unique card you
// command to draw a card.": its second order shuffles the player's own dilemma pile, never in a bot game; its third
// discards a card of the hand of the card title of a unique card the player commands, then draws one. The other cards
// are invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { isPlayEffectRecord, isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { orderCardsOf } from '../../../app/decks/practice/orders';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { orderModelsOf } from '../../../lib/orderModels';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, row: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '1', type, name: id, originalName: id, gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const RULE_76 = card('r76', 'event', {
  name: 'rule of acquisition #76',
  originalName: 'Rule of Acquisition #76',
  keywords: 'Rule.',
  gametext: "To play this event, you must command three [Fer] personnel. Plays in your core. Order - Return a Rule to its owner's hand.",
});
const OPTIMISM = card('opt', 'event', {
  name: 'optimism',
  originalName: 'Optimism',
  gametext:
    'Plays in your core. Order - Place a card from hand on the bottom of your deck. Order - Shuffle your dilemma pile. Order - Discard a card from hand that has the same title as a unique card you command to draw a card.',
});
const otherRule = card('r2', 'event', { name: 'invented rule', originalName: 'Invented Rule', keywords: 'Rule.' });
const plainEvent = card('ev', 'event', { name: 'invented event', originalName: 'Invented Event' });
const personnel = (id: string, title: string, unique: boolean) =>
  card(id, 'personnel', { name: title.toLowerCase(), originalName: title, unique: unique ? 'Y' : 'N' });
const ids = (cards: CardInstance[] | undefined) => (cards ?? []).map((c) => c.id);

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
const withAwayTeam = (t: TableState, team: CardInstance[]): TableState => ({
  ...t,
  missions: t.missions.map((slot, i) => (i === 0 ? { ...slot, awayTeam: team } : slot)),
});

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offered = (game: GameState, id: string, order: number) =>
  availableOrdersOf(game).some((o) => o.instance.id === id && o.model.index === order);

describe("Rule of Acquisition #76's order (#2553): Return a Rule to its owner's hand", () => {
  it('is an order with no cost of the verb return, one event in play with the keyword Rule', () => {
    const [model] = orderModelsOf('Rule of Acquisition #76');
    expect(model.text).toBe("Return a Rule to its owner's hand.");
    expect(model.cost).toEqual([]);
    expect(model.steps).toEqual([
      { kind: 'return', of: { kind: 'eventsInPlay', exactly: { count: 1, test: [{ keywords: ['rule'] }], testText: 'Rule' } } },
    ]);
    expect(STEP_OF_EVENT.returned).toBe('cards.returned');
  });

  it('returns itself to the hand, with its game event, in one entry and one undo', () => {
    const start = initialGameState(table({ core: [RULE_76, plainEvent] }));
    expect(offered(start, 'r76', 0)).toBe(true);
    const used = dispatch(start, { type: 'useOrder', id: 'r76', order: 0 });
    expect(pendingOrderOf(used)?.stage.lead).toMatchObject({ kind: 'return' });
    const done = dispatch(used, { type: 'effectStep', ids: ['r76'] });
    expect(ids(done.table.hand)).toEqual(['r76']);
    expect(ids(done.table.core)).toEqual(['ev']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.log).toHaveLength(1);
    expect(logEntryText(done.log[0])).toBe("Used Rule of Acquisition #76's order: returned Rule of Acquisition #76 to hand");
    const events = gameEventsOf(done.log[0], done.table);
    expect(events.filter((e) => e.kind === 'returned')).toMatchObject([{ kind: 'returned', cards: [{ id: 'r76' }], to: 'hand' }]);
    expect(events.some((e) => e.kind === 'destroyed' || e.kind === 'discarded')).toBe(false);
    expect(dispatch(done, { type: 'undo' }).table).toBe(start.table);
  });

  it('returns another Rule, and its placed cards go to the discard pile', () => {
    const placed = card('p1', 'personnel', { name: 'placed', originalName: 'Placed' });
    const start = initialGameState(table({ core: [RULE_76, { ...otherRule, placedOn: [placed] }] }));
    const done = dispatch(dispatch(start, { type: 'useOrder', id: 'r76', order: 0 }), { type: 'effectStep', ids: ['r2'] });
    expect(ids(done.table.hand)).toEqual(['r2']);
    expect(ids(done.table.core)).toEqual(['r76']);
    expect(ids(done.table.discard)).toEqual(['p1']);
  });

  it('refuses an event that is not a Rule, two Rules, or none', () => {
    const used = dispatch(initialGameState(table({ core: [RULE_76, otherRule, plainEvent] })), { type: 'useOrder', id: 'r76', order: 0 });
    for (const sent of [['ev'], ['r76', 'r2'], [], undefined]) expect(dispatch(used, { type: 'effectStep', ids: sent })).toBe(used);
  });

  it('restores its record from a saved log, and drops a malformed one', () => {
    const start = initialGameState(table({ core: [RULE_76] }));
    const done = dispatch(dispatch(start, { type: 'useOrder', id: 'r76', order: 0 }), { type: 'effectStep', ids: ['r76'] });
    const saved = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(saved)).toBe(true);
    expect(logEntryText(saved)).toBe(logEntryText(done.log[0]));
    expect(isPlayEffectRecord({ steps: [{ step: 'return', cards: [] }] })).toBe(true);
    expect(isPlayEffectRecord({ steps: [{ step: 'return', cards: [3] }] })).toBe(false);
  });
});

describe("Optimism's second order (#2553): Shuffle your dilemma pile", () => {
  const pile = ['d1', 'd2', 'd3'].map((id) => card(id, 'dilemma'));

  it('is an order with no cost that shuffles the dilemma pile, kept to the player’s own pile', () => {
    const model = orderModelsOf('Optimism').find((m) => m.index === 1)!;
    expect(model.text).toBe('Shuffle your dilemma pile.');
    expect(model.cost).toEqual([]);
    expect(model.steps).toEqual([{ kind: 'shuffle', pile: 'dilemmaPile' }]);
    expect(model.needsOwnDilemmaPile).toBe(true);
  });

  it('shuffles the dilemma pile, with a shuffled event of the dilemma pile', () => {
    const start = initialGameState(table({ core: [OPTIMISM], dilemmaPile: pile }));
    expect(offered(start, 'opt', 1)).toBe(true);
    const used = dispatch(start, { type: 'useOrder', id: 'opt', order: 1 });
    expect(pendingOrderOf(used)?.stage.lead).toEqual({ kind: 'shuffle', pile: 'dilemmaPile' });
    const done = dispatch(used, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.dilemmaPile).sort()).toEqual(['d1', 'd2', 'd3']);
    expect(done.log).toHaveLength(1);
    const events = gameEventsOf(done.log[0], done.table);
    expect(events.filter((e) => e.kind === 'shuffled')).toMatchObject([{ kind: 'shuffled', pile: 'dilemmaPile', withHand: false }]);
  });

  it('is not offered in a bot game, where the dilemma pile is the bot’s; its other orders are', () => {
    const bot = table({ core: [OPTIMISM], dilemmaPile: pile, opponent: 'bot' });
    const orders = orderCardsOf(bot)
      .filter((o) => o.instance.id === 'opt')
      .map((o) => o.model.index);
    expect(orders).toEqual([0, 2]);
  });
});

describe("Optimism's third order (#2553): Discard a card from hand that has the same title as a unique card you command to draw a card", () => {
  const unique = personnel('u1', 'Invented Captain', true);
  const common = personnel('c1', 'Invented Crewman', false);
  const copyOfUnique = personnel('h1', 'Invented Captain', true);
  const copyOfCommon = personnel('h2', 'Invented Crewman', false);
  const deck = [card('top', 'event'), card('next', 'event')];
  const start = () =>
    initialGameState(withAwayTeam(table({ core: [OPTIMISM], hand: [copyOfUnique, copyOfCommon], drawDeck: deck }), [unique, common]));

  it('costs a discard of a card of the hand of the title of a unique card the player commands, and draws one', () => {
    const model = orderModelsOf('Optimism').find((m) => m.index === 2)!;
    expect(model.text).toBe('Discard a card from hand that has the same title as a unique card you command to draw a card.');
    expect(model.cost).toEqual([
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          text: 'a card with the same title as a unique card you command',
          sameTitleAsCommandedUnique: true,
        },
      },
    ]);
    expect(model.steps).toEqual([{ kind: 'draw', count: { kind: 'fixed', count: 1 } }]);
  });

  it('discards the copy of the unique card and draws the top card', () => {
    const game = start();
    expect(offered(game, 'opt', 2)).toBe(true);
    const paid = dispatch(game, { type: 'useOrder', id: 'opt', order: 2, ids: ['h1'] });
    expect(ids(paid.table.discard)).toEqual(['h1']);
    const done = dispatch(paid, { type: 'effectStep' });
    expect(ids(done.table.discard)).toEqual(['h1']);
    expect(ids(done.table.hand)).toEqual(['h2', 'top']);
    expect(ids(done.table.drawDeck)).toEqual(['next']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.log).toHaveLength(1);
  });

  it('refuses a card whose title is of no unique card the player commands', () => {
    const game = start();
    expect(dispatch(game, { type: 'useOrder', id: 'opt', order: 2, ids: ['h2'] })).toBe(game);
  });

  it('refuses the copy once the unique card is stopped, or gone', () => {
    const stopped = withAwayTeam(table({ core: [OPTIMISM], hand: [copyOfUnique], drawDeck: deck }), [{ ...unique, stopped: true }]);
    const game = initialGameState(stopped);
    expect(dispatch(game, { type: 'useOrder', id: 'opt', order: 2, ids: ['h1'] })).toBe(game);
    const none = initialGameState(table({ core: [OPTIMISM], hand: [copyOfUnique], drawDeck: deck }));
    expect(dispatch(none, { type: 'useOrder', id: 'opt', order: 2, ids: ['h1'] })).toBe(none);
  });
});
