// Issue #2554 (part 2 of #2472).
// - Vendetta: "Order - Stop your Genetically Enhanced personnel to examine the top card of your deck, then place it on
//   the top or bottom of your deck or in your discard pile." An examine that takes none and replaces the card on top,
//   then a choice of three: leave it, place it on the bottom, or discard it.
// - Straight and Steady: "Order - Destroy this event to download a card that has a cost equal to the number of cards
//   on this event." The cost records the count before the destroy moves the event and its cards.
// The events are the published cards; every other card is invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { orderModelsOf } from '../../../lib/orderModels';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, row: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '1', type, name: id, originalName: id, gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const VENDETTA = card('ven', 'event', {
  name: 'vendetta',
  originalName: 'Vendetta',
  gametext:
    'Plays in your core. Order - Stop your Genetically Enhanced personnel to examine the top card of your deck, then place it on the top or bottom of your deck or in your discard pile.',
});
const straightAndSteady = (placedOn?: CardInstance[]): CardInstance => ({
  ...card('sas', 'event', {
    name: 'straight and steady',
    originalName: 'Straight and Steady',
    gametext:
      'To play this event, you must command three [SF] personnel. Plays in your core. When your personnel aboard a [SF] ship uses a skill to complete a mission worth 40 or more points, you may place a card from hand on this event. Order - Destroy this event to download a card that has a cost equal to the number of cards on this event.',
  }),
  ...(placedOn ? { placedOn } : {}),
});
const enhanced = (id: string) =>
  card(id, 'personnel', { name: `invented augment ${id}`, originalName: `Invented Augment ${id}`, keywords: 'Genetically Enhanced.' });
const plainPerson = card('plain', 'personnel', { name: 'invented ensign', originalName: 'Invented Ensign' });
const deckCard = (id: string, cost = '1') => card(id, 'equipment', { name: `invented ${id}`, originalName: `Invented ${id}`, cost });
const ids = (cards: CardInstance[] | undefined) => (cards ?? []).map((c) => c.id);

const table = (over: Partial<TableState> = {}, team: CardInstance[] = []): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: card(`m${i}`, 'mission', { name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' }),
    ships: [],
    awayTeam: i === 0 ? team : [],
    underMission: [],
  })),
  ...over,
});

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offered = (game: GameState, id: string) => availableOrdersOf(game).some((o) => o.instance.id === id && o.model.index === 0);
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe("Vendetta's order (#2554)", () => {
  const deck = () => ['d1', 'd2', 'd3'].map((id) => deckCard(id));
  const start = () => initialGameState(table({ core: [VENDETTA], drawDeck: deck() }, [enhanced('ge'), plainPerson]));
  const examined = () => {
    const used = dispatch(start(), { type: 'useOrder', id: 'ven', order: 0, ids: ['ge'] });
    expect(used.table.missions[0].awayTeam.find((c) => c.id === 'ge')?.stopped).toBe(true);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('examine');
    const seen = dispatch(used, { type: 'effectStep', take: [], top: ['d1'] });
    expect(pendingOrderOf(seen)?.stage.lead.kind).toBe('chooseOne');
    return seen;
  };

  it('is an order whose cost stops a Genetically Enhanced personnel, and refuses any other personnel', () => {
    const [model] = orderModelsOf('Vendetta');
    expect(model.steps.map((s) => s.kind)).toEqual(['examine', 'chooseOne']);
    expect(offered(start(), 'ven')).toBe(true);
    // An order's offer leaves the pick to its panel (`costPayable`); the payment refuses a personnel of no such keyword.
    const none = initialGameState(table({ core: [VENDETTA], drawDeck: deck() }, [plainPerson]));
    expect(dispatch(none, { type: 'useOrder', id: 'ven', order: 0, ids: ['plain'] })).toBe(none);
    expect(dispatch(start(), { type: 'useOrder', id: 'ven', order: 0, ids: ['plain'] }).log).toEqual([]);
  });

  it('leaves the top card on top', () => {
    const done = dispatch(examined(), { type: 'effectStep', option: 0 });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.drawDeck)).toEqual(['d1', 'd2', 'd3']);
    expect(ids(done.table.discard)).toEqual([]);
  });

  it('places the top card on the bottom of the deck', () => {
    const chosen = dispatch(examined(), { type: 'effectStep', option: 1 });
    expect(pendingOrderOf(chosen)?.stage.lead.kind).toBe('place');
    const done = dispatch(chosen, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.drawDeck)).toEqual(['d2', 'd3', 'd1']);
  });

  it('places the top card in the discard pile, in one entry that reads back', () => {
    const chosen = dispatch(examined(), { type: 'effectStep', option: 2 });
    expect(pendingOrderOf(chosen)?.stage.lead.kind).toBe('discard');
    const done = dispatch(chosen, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.drawDeck)).toEqual(['d2', 'd3']);
    expect(ids(done.table.discard)).toEqual(['d1']);
    expect(done.log.length).toBe(1);
    expect(isRecordEntry(JSON.parse(JSON.stringify(done.log[0])))).toBe(true);
    expect(lastText(done)).toMatch(/Invented d1/);
  });
});

describe("Straight and Steady's order (#2554)", () => {
  const deck = () => [deckCard('c0', '0'), deckCard('c1', '1'), deckCard('c2', '2'), deckCard('c2b', '2'), deckCard('c3', '3')];
  const two = () => [deckCard('on1'), deckCard('on2')];

  it('with two cards on it, destroys the event and its cards and offers only cost-2 cards', () => {
    const [model] = orderModelsOf('Straight and Steady');
    expect(model.cost).toEqual([{ kind: 'destroy', of: { kind: 'thisCard' } }]);
    const start = initialGameState(table({ core: [straightAndSteady(two())], drawDeck: deck() }));
    expect(offered(start, 'sas')).toBe(true);
    const used = dispatch(start, { type: 'useOrder', id: 'sas', order: 0 });
    expect(ids(used.table.core)).toEqual([]);
    expect(ids(used.table.discard).sort()).toEqual(['on1', 'on2', 'sas']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('download');
    for (const wrong of ['c0', 'c1', 'c3']) expect(dispatch(used, { type: 'effectStep', ids: [wrong] })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', ids: ['c2b'] });
    expect(ids(done.table.hand)).toEqual(['c2b']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(isRecordEntry(JSON.parse(JSON.stringify(done.log[0])))).toBe(true);
  });

  it('with no card on it, takes a card of cost 0', () => {
    const used = dispatch(initialGameState(table({ core: [straightAndSteady()], drawDeck: deck() })), {
      type: 'useOrder',
      id: 'sas',
      order: 0,
    });
    expect(dispatch(used, { type: 'effectStep', ids: ['c1'] })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', ids: ['c0'] });
    expect(ids(done.table.hand)).toEqual(['c0']);
  });
});
