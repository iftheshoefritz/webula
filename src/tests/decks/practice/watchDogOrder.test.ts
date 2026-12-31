// Issue #2516 (part 1 of #2433): Watch Dog, "To play this event, you must command three [AU][SF] personnel. Plays in
// your core. While your personnel is facing a dilemma, you may play interrupts on this event as if they were in hand.
// Order - Place an interrupt from hand on this event." The order is the verb place, of the cards of the hand the player
// picks (`fromHand`) onto the order's own card (`onThis`). Glossary › play and place (p. 18): "When you "place" a card
// somewhere in play … you have not "played" that card." The cards beside Watch Dog are invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { placeRecordName } from '../../../app/decks/practice/game/instructions/place';
import { isPlayEffectRecord, isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { orderModelsOf } from '../../../lib/orderModels';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, row: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '1', type, name: id, originalName: id, gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const WATCH_DOG = card('dog', 'event', {
  name: 'watch dog',
  originalName: 'Watch Dog',
  gametext:
    'To play this event, you must command three [AU][SF] personnel. Plays in your core. While your personnel is facing a dilemma, you may play interrupts on this event as if they were in hand. Order - Place an interrupt from hand on this event.',
});
const interrupt = (id: string) => card(id, 'interrupt', { name: `invented ${id}`, originalName: `Invented ${id}` });
const ids = (cards: CardInstance[] | undefined) => (cards ?? []).map((c) => c.id);

const table = (hand: CardInstance[], segment: TableState['segment'] = 'orders'): TableState => ({
  ...initialTableState,
  segment,
  hand,
  core: [WATCH_DOG],
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: card(`m${i}`, 'mission', { name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 's' }),
    ships: [],
    awayTeam: [],
    underMission: [],
  })),
});
const HAND = [card('e1', 'event'), interrupt('i1'), interrupt('i2')];

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offered = (game: GameState) => availableOrdersOf(game).some((o) => o.instance.id === 'dog' && o.model.index === 0);

describe("Watch Dog's order (#2516): Place an interrupt from hand on this event", () => {
  it('is an order of the verb place, from the hand onto this card', () => {
    const [model] = orderModelsOf('Watch Dog');
    expect(model.text).toBe('Place an interrupt from hand on this event.');
    expect(model.cost).toEqual([]);
    expect(model.steps).toEqual([
      { kind: 'place', of: { kind: 'fromHand', count: 1, test: [{ types: ['interrupt'] }], text: 'an interrupt' }, to: { kind: 'onThis' } },
    ]);
    expect(placeRecordName(model.steps[0] as Parameters<typeof placeRecordName>[0])).toBe('handOnThis');
  });

  it('places the picked interrupt on Watch Dog, and it leaves the hand, in one entry and one undo', () => {
    const start = initialGameState(table(HAND));
    expect(offered(start)).toBe(true);
    const used = dispatch(start, { type: 'useOrder', id: 'dog', order: 0 });
    expect(pendingOrderOf(used)?.stage.lead).toMatchObject({ kind: 'place', to: { kind: 'onThis' } });
    const done = dispatch(used, { type: 'effectStep', ids: ['i2'] });
    expect(ids(done.table.hand)).toEqual(['e1', 'i1']);
    expect(ids(done.table.core[0].placedOn)).toEqual(['i2']);
    expect(ids(done.table.discard)).toEqual([]);
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.log).toHaveLength(1);
    expect(logEntryText(done.log[0])).toBe("Used Watch Dog's order: placed Invented i2 from hand on Watch Dog");
    const events = gameEventsOf(done.log[0], done.table);
    expect(events.filter((e) => e.kind === 'placed')).toMatchObject([{ kind: 'placed', cards: [{ id: 'i2' }], to: 'onThis' }]);
    expect(events.some((e) => e.kind === 'played')).toBe(false);
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table).toBe(start.table);
  });

  it('refuses a card that is not an interrupt of the hand, two cards, or none', () => {
    const used = dispatch(initialGameState(table(HAND)), { type: 'useOrder', id: 'dog', order: 0 });
    for (const sent of [['e1'], ['i1', 'i2'], [], ['dog'], undefined]) expect(dispatch(used, { type: 'effectStep', ids: sent })).toBe(used);
  });

  it('is not offered with no interrupt in hand, nor outside the orders segment', () => {
    expect(offered(initialGameState(table([card('e1', 'event')])))).toBe(false);
    expect(offered(initialGameState(table([])))).toBe(false);
    expect(offered(initialGameState(table(HAND, 'playAndDraw')))).toBe(false);
  });

  it('restores its record from a saved log, and drops a malformed one', () => {
    const used = dispatch(initialGameState(table(HAND)), { type: 'useOrder', id: 'dog', order: 0 });
    const done = dispatch(used, { type: 'effectStep', ids: ['i1'] });
    const saved = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(saved)).toBe(true);
    expect(logEntryText(saved)).toBe(logEntryText(done.log[0]));
    expect(isPlayEffectRecord({ steps: [{ step: 'handOnThis', cards: [] }] })).toBe(true);
    for (const bad of [
      { step: 'handOnThis', cards: [3] },
      { step: 'handOnThis', cards: ['x'], on: '' },
    ])
      expect(isPlayEffectRecord({ steps: [bad] })).toBe(false);
  });
});
