// Issue #2483 (part 3 of #2436): Deal With the Count Man, an event of the core. "Name a personnel. At the start of each
// Execute Orders segment, each personnel who has that card title cannot use abilities, attributes, and skills until the
// end of each turn. At the start of each of your turns, place the top card of your deck on this event." "At the start of
// your Execute Orders segment, you may begin taking actions." (Rulebook v4, Turn Sequence, p. 8). A marked personnel's
// rows apply nowhere and it offers no order, its attributes read 0 (the owner's decision on #2483) and it has no skill.
// The cards are real rows of the card data; the deck is invented.
import { CardInstance, initialTableState, MISSION_SLOTS, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { orderCardsOf } from '../../../app/decks/practice/orders';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { findInstanceAnywhere } from '../../../app/decks/practice/tableReducer';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf } from '../../../lib/modifiers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TITLE = 'Deal With the Count Man';
const MARK =
  'At the start of each Execute Orders segment, each personnel who has that card title cannot use abilities, attributes, and skills until the end of each turn.';
const PLACE = 'At the start of each of your turns, place the top card of your deck on this event.';
const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};
const KRIM = 'Krim Thoughtful Tactician';
const HOSHI = "Hoshi Sato Captain's Woman";
const filler = (id: string): CardInstance => ({
  id,
  card: { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' },
  face: 'down',
});
// Turn 2 at Play and Draw, a bot game with an empty hand: the event in the core naming `named`, Krim (p0) and Hoshi (p1)
// in the away team at Moab IV. Hoshi: "While you have no cards in hand, this personnel and each of your Leadership
// personnel present are attributes +1." Krim, a Leadership personnel, has an order.
const table = (named?: string): TableState => ({
  ...initialTableState,
  opponent: 'bot',
  turn: 2,
  core: [{ id: 'e1', card: row(TITLE), face: 'up', ...(named ? { named } : {}) }],
  drawDeck: ['d0', 'd1', 'd2'].map(filler),
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? { id: 'm0', card: row('Moab IV Avert Danger'), face: 'up' as const } : null,
    ships: [],
    awayTeam:
      i === 0
        ? [
            { id: 'p0', card: row(KRIM), face: 'up' },
            { id: 'p1', card: row(HOSHI), face: 'up' },
          ]
        : [],
    underMission: [],
  })),
});
const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offers = (game: GameState): TriggerOffer[] => pendingTriggersOf(game).filter((o) => o.target.source === 'e1');
const take = (game: GameState): GameState => {
  const [offer] = offers(game);
  if (!offer) throw new Error('no offer');
  const taken = dispatch(game, { type: 'useTrigger', target: offer.target });
  return pendingTriggerOf(taken) ? dispatch(taken, { type: 'effectStep' }) : taken;
};
// The advance to Execute Orders, and the mark's trigger taken.
const toOrders = (named?: string): GameState => take(dispatch(initialGameState(table(named)), { type: 'advanceSegment' }));
const integrity = (game: GameState, id: string) =>
  attributeOf(tableReadOf(game.table).view, modifierCardOf(findInstanceAnywhere(game.table, id)!.instance), 'integrity');

describe(`${TITLE} (#2483)`, () => {
  it('quotes its clauses: the name of its play, the mark and the place', () => {
    const abilities = cardDefinitionOf(TITLE)!.abilities;
    expect(abilities.map((a) => a.clause)).toEqual(['To play this event, you must command a Thief.', 'Name a personnel.', MARK, PLACE]);
    expect(abilities[2].opens).toEqual({ when: 'segment.started' });
    for (const clause of [MARK, PLACE]) expect(String(row(TITLE).gametext)).toContain(clause.toLowerCase());
  });

  it('is offered at the start of Execute Orders, not at the start of the turn', () => {
    const orders = dispatch(initialGameState(table('Krim')), { type: 'advanceSegment' });
    expect(orders.table.segment).toBe('orders');
    expect(offers(orders).map((o) => o.row.text)).toEqual([MARK]);
  });

  it('marks the named personnel to the end of the turn: attributes 0, no skill, no order, and its rows apply nowhere', () => {
    const before = initialGameState(table('Krim'));
    // Hoshi's +1 reaches Krim, a Leadership personnel, while the hand is empty.
    expect(integrity(before, 'p0')).toBe(7);
    expect(orderCardsOf(before.table).some((o) => o.instance.id === 'p0')).toBe(true);
    const marked = toOrders('Krim');
    expect(marked.table.turnTimed).toEqual([{ title: TITLE, sourceId: 'e1', targetId: 'p0', changes: {}, cannotUse: true }]);
    expect(logEntryText(marked.log[marked.log.length - 1])).toContain(
      'Krim Thoughtful Tactician cannot use abilities, attributes and skills until the end of the turn',
    );
    expect(integrity(marked, 'p0')).toBe(0);
    expect(orderCardsOf(marked.table).some((o) => o.instance.id === 'p0')).toBe(false);
    const botRow = pileTableInputOf(marked.table, 0, undefined, true).cards.find((c) => c.id === 'p0')?.card;
    expect(String(botRow?.skills ?? '')).toBe('');
    // A personnel with another title is unaffected: Hoshi keeps her own +1.
    expect(integrity(marked, 'p1')).toBe(3);
  });

  it("switches off the named personnel's rows: Krim loses Hoshi's +1 when Hoshi is named", () => {
    const marked = toOrders('Hoshi Sato');
    expect(integrity(marked, 'p0')).toBe(6);
    expect(integrity(marked, 'p1')).toBe(0);
  });

  it('runs the mark with its take, with no effect step: the page sends only the use', () => {
    const atOrders = dispatch(initialGameState(table('Krim')), { type: 'advanceSegment' });
    const [offer] = offers(atOrders);
    const taken = dispatch(atOrders, { type: 'useTrigger', target: offer.target });
    expect(pendingTriggerOf(taken)).toBeNull();
    expect(integrity(taken, 'p0')).toBe(0);
  });

  it('marks no one with no name', () => {
    const marked = toOrders();
    expect(marked.table.turnTimed ?? []).toEqual([]);
    expect(logEntryText(marked.log[marked.log.length - 1])).toContain('named no personnel in play');
  });

  it('keeps the mark after the event leaves play, through a save, until the next turn clears it', () => {
    const marked = toOrders('Krim');
    const gone: GameState = { ...marked, table: { ...marked.table, core: [] } };
    expect(integrity(gone, 'p0')).toBe(0);
    const deck = Object.fromEntries([
      ...[TITLE, KRIM, HOSHI, 'Moab IV Avert Danger'].map((n) => [row(n).collectorsinfo, { row: row(n), count: 1 }]),
      ...marked.table.drawDeck.map((c) => [`filler-${c.id}`, { row: c.card, count: 1 }]),
    ]);
    const restored = fromSavedGame(JSON.stringify(toSavedGame(marked.table, deck, 'builder')), deck)!.table;
    expect(restored.turnTimed).toEqual(marked.table.turnTimed);
    // Discard, then the next turn.
    const next = dispatch(dispatch(marked, { type: 'advanceSegment' }), { type: 'advanceSegment' });
    expect(next.table.turn).toBe(3);
    expect(next.table.turnTimed ?? []).toEqual([]);
  });

  it('places the top card of the deck on the event at the start of the turn', () => {
    const t: TableState = { ...table('Krim'), segment: 'discard' };
    const next = dispatch(initialGameState(t), { type: 'advanceSegment' });
    expect(next.table.turn).toBe(3);
    const placed = take(next);
    expect(placed.table.core[0].placedOn?.map((c) => c.id)).toEqual(['d0']);
    expect(placed.table.drawDeck.map((c) => c.id)).toEqual(['d1', 'd2']);
  });
});
