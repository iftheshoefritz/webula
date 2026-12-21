// Issue #2558 (part 2 of #2473).
// - Desperate Sacrifice: "Order - If you command four events, destroy this event to make each player choose two events
//   he or she commands, then destroy each other event he or she commands." Only the player's own events.
// - Moment of Triumph: "Order - Stop your Genetically Enhanced personnel to destroy an event with a cost less than that
//   personnel's." An interrupt's order from the hand; its prevent clause is not modelled.
// The two cards are the published ones; every other card is invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { orderModelsOf } from '../../../lib/orderModels';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const SACRIFICE = card('ds', {
  type: 'event',
  name: 'desperate sacrifice',
  originalName: 'Desperate Sacrifice',
  cost: '3',
  gametext:
    'Plays in your core. Order - If you command four events, destroy this event to make each player choose two events he or she commands, then destroy each other event he or she commands.',
});
const TRIUMPH = card('mt', {
  type: 'interrupt',
  name: 'moment of triumph',
  originalName: 'Moment of Triumph',
  cost: '0',
  gametext:
    "When an event is played, if the number of Genetically Enhanced personnel you command is greater than the cost of that event, prevent that event and place it in its owner's discard pile. Order - Stop your Genetically Enhanced personnel to destroy an event with a cost less than that personnel's.",
});
const event = (id: string, cost = '1') =>
  card(id, { type: 'event', name: `invented event ${id}`, originalName: `Invented Event ${id}`, cost });
const person = (id: string, cost: string, keywords = '') =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    cost,
    keywords,
    integrity: '5',
    cunning: '5',
    strength: '5',
  });

function table(over: Partial<TableState>, awayTeam: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'P' }),
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);

describe("Desperate Sacrifice's order (#2558)", () => {
  const onMission = event('placed');
  const start = () => {
    const t = table({ core: [SACRIFICE, event('e1'), event('e2'), event('e3')] });
    t.missions[1] = { ...t.missions[1], mission: { ...t.missions[1].mission!, placedOn: [onMission] } };
    return initialGameState(t);
  };

  it('destroys itself, keeps the two events picked and destroys each other event the player commands', () => {
    const s = start();
    expect(orderModelsOf('Desperate Sacrifice')[0].condition).toMatchObject({ kind: 'table' });
    expect(availableOrdersOf(s).some((o) => o.instance.id === 'ds')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'ds', order: 0 });
    expect(used.table.core.map((c) => c.id)).toEqual(['e1', 'e2', 'e3']);
    expect(used.table.discard.map((c) => c.id)).toEqual(['ds']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    // One kept, three kept, or a card that is no event the player commands: refused.
    expect(run(used, { type: 'effectStep', ids: ['e1'] })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: ['e1', 'e2', 'e3'] })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: ['e1', 'ds'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['e2', 'placed'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.core.map((c) => c.id)).toEqual(['e2']);
    expect(done.table.missions[1].mission?.placedOn?.map((c) => c.id)).toEqual(['placed']);
    expect(done.table.discard.map((c) => c.id).sort()).toEqual(['ds', 'e1', 'e3']);
    expect(isRecordEntry(JSON.parse(JSON.stringify(done.log[0])))).toBe(true);
    expect(logEntryText(done.log[0])).toBe(
      "Used Desperate Sacrifice's order: destroyed Desperate Sacrifice, destroyed Invented Event e1 and Invented Event e3",
    );
  });

  it('keeps every event with two or fewer left', () => {
    const s = initialGameState(table({ core: [SACRIFICE, event('e1')] }));
    const used = run(s, { type: 'useOrder', id: 'ds', order: 0 });
    expect(run(used, { type: 'effectStep', ids: [] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['e1'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.core.map((c) => c.id)).toEqual(['e1']);
  });
});

describe("Moment of Triumph's order (#2558)", () => {
  const start = () =>
    initialGameState(
      table({ hand: [TRIUMPH], core: [event('c1', '1'), event('c2', '2'), event('c3', '3')] }, [
        person('ge', '3', 'Genetically Enhanced'),
        person('plain', '5'),
      ]),
    );

  it('stops a Genetically Enhanced personnel and destroys only an event of a cost below that personnel’s', () => {
    const s = start();
    expect(availableOrdersOf(s).some((o) => o.instance.id === 'mt')).toBe(true);
    // A personnel with no Genetically Enhanced keyword pays nothing.
    expect(run(s, { type: 'useOrder', id: 'mt', order: 0, ids: ['plain'] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'mt', order: 0, ids: ['ge'] });
    expect(used.table.missions[0].awayTeam.find((c) => c.id === 'ge')?.stopped).toBe(true);
    expect(used.table.hand).toEqual([]);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    // The personnel's cost is 3: an event of cost 3 is not less.
    expect(run(used, { type: 'effectStep', ids: ['c3'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['c2'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.core.map((c) => c.id)).toEqual(['c1', 'c3']);
    expect(done.table.discard.map((c) => c.id).sort()).toEqual(['c2', 'mt']);
    expect(isRecordEntry(JSON.parse(JSON.stringify(done.log[0])))).toBe(true);
    expect(logEntryText(done.log[0])).toContain('stopped Invented ge');
    expect(logEntryText(done.log[0])).toContain('destroyed Invented Event c2');
  });

  it('records the stopped personnel’s printed cost on the order’s cost record', () => {
    const used = run(start(), { type: 'useOrder', id: 'mt', order: 0, ids: ['ge'] });
    const entry = used.log[used.log.length - 1];
    expect(entry.kind === 'orderUsed' ? entry.cost : undefined).toMatchObject({ stopped: ['Invented ge'], stoppedCost: 3 });
  });
});
