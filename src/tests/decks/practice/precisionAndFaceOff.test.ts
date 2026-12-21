// Issue #2557 (part 1 of #2473): the first orders that change numbers, by the effect step `modify`, kept on the table's
// `turnTimed` until `nextTurn`.
// - Preeminent Precision: "Order - Stop your [SF] Engineer aboard your ship to make that ship Range +2 until the end of
//   this turn."
// - Face Off: "Order - Kill your captive to make each of your [Vid] personnel attributes +1 and each opponent's personnel
//   attributes -1 until the start of your next turn. You may do this only once each turn." The opponent's -1 is not
//   modelled.
// The events are the published cards; every other card is invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { shipRangeOnTable } from '../../../app/decks/practice/shipRange';
import { personnelAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { attributesOnTableOf } from '../../../app/decks/practice/attributesOnTable';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const PRECISION = card('pp', {
  type: 'event',
  name: 'preeminent precision',
  originalName: 'Preeminent Precision',
  gametext:
    'To play this event, you must command three [SF] personnel. Plays in your core. Order - Stop your [SF] Engineer aboard your ship to make that ship Range +2 until the end of this turn.',
});
const FACE_OFF = card('fo', {
  type: 'event',
  name: 'face off',
  originalName: 'Face Off',
  gametext:
    "To play this event, you must command three [Vid] personnel. Plays in your core. Order - Kill your captive to make each of your [Vid] personnel attributes +1 and each opponent's personnel attributes -1 until the start of your next turn. You may do this only once each turn.",
});
const person = (id: string, row: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const ship = (id: string, crew: CardInstance[]): CardInstance => ({
  ...card(id, { type: 'ship', name: `invented ship ${id}`, originalName: `Invented Ship ${id}`, range: '7', weapons: '6', shields: '6' }),
  crew,
});

function table(over: Partial<TableState> = {}, slot0: Partial<TableState['missions'][number]> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'S' }),
      ships: [],
      awayTeam: [],
      underMission: [],
      ...(i === 0 ? slot0 : {}),
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (state: GameState, id: string) => availableOrdersOf(state).some((o) => o.instance.id === id);
const shipOf = (state: GameState, id: string) => state.table.missions.flatMap((s) => s.ships).find((c) => c.id === id)!;

describe("Preeminent Precision's order (#2557)", () => {
  const engineer = person('eng', { affiliation: 'Starfleet', skills: 'Engineer' });
  const start = () =>
    initialGameState(
      table(
        { core: [PRECISION] },
        { ships: [ship('sh', [engineer])], awayTeam: [person('ground', { affiliation: 'Starfleet', skills: 'Engineer' })] },
      ),
    );

  it('stops only an [SF] Engineer aboard a ship, and makes that ship Range +2 until the next turn', () => {
    const s = start();
    expect(offered(s, 'pp')).toBe(true);
    expect(shipRangeOnTable(s.table, shipOf(s, 'sh'))).toBe(7);
    // The Engineer of the away team is aboard no ship.
    expect(run(s, { type: 'useOrder', id: 'pp', order: 0, ids: ['ground'] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'pp', order: 0, ids: ['eng'] });
    expect(shipOf(used, 'sh').crew?.[0].stopped).toBe(true);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('modify');
    const done = run(used, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(shipRangeOnTable(done.table, shipOf(done, 'sh'))).toBe(9);
    // The band of the ship shows it: the map reads the table's `turnTimed`, which PracticeTable passes it.
    expect(attributesOnTableOf(done.table, true).sh).toEqual({ range: 9 });
    expect(isRecordEntry(JSON.parse(JSON.stringify(done.log[0])))).toBe(true);
    expect(logEntryText(done.log[0])).toContain('stopped Invented eng');
    expect(logEntryText(done.log[0])).toContain('made Invented Ship sh Range +2');
    const next = { ...done, table: tableReducer(done.table, { type: 'nextTurn' }) };
    expect(shipRangeOnTable(next.table, shipOf(next, 'sh'))).toBe(7);
  });
});

describe("Face Off's order (#2557)", () => {
  const vid = (id: string) => person(id, { affiliation: 'Vidiian' });
  const start = (brig: CardInstance[] = [person('cap')]) =>
    initialGameState(table({ core: [FACE_OFF], brig }, { awayTeam: [vid('v1'), vid('v2'), person('fed', { icons: '[TNG]' })] }));
  const at = (state: GameState, id: string) =>
    personnelAttributesOnTable(
      state.table,
      state.table.missions[0].awayTeam.find((c) => c.id === id)!,
    );

  it('is not offered with an empty brig', () => {
    expect(offered(start([]), 'fo')).toBe(false);
    expect(offered(start(), 'fo')).toBe(true);
  });

  it('kills the captive and makes each [Vid] personnel attributes +1 until the next turn, once each turn', () => {
    const used = run(start(), { type: 'useOrder', id: 'fo', order: 0, ids: ['cap'] });
    expect(used.table.brig).toEqual([]);
    expect(used.table.discard.map((c) => c.id)).toEqual(['cap']);
    const done = run(used, { type: 'effectStep' });
    expect(at(done, 'v1')).toMatchObject({ integrity: 6, cunning: 6, strength: 6 });
    expect(at(done, 'v2')).toMatchObject({ integrity: 6, cunning: 6, strength: 6 });
    expect(at(done, 'fed')).toMatchObject({ integrity: 5, cunning: 5, strength: 5 });
    expect(logEntryText(done.log[0])).toContain('killed Invented cap');
    // Once each turn, even with a second captive.
    const again = { ...done, table: { ...done.table, brig: [person('cap2')] } };
    expect(offered(again, 'fo')).toBe(false);
    const next = { ...done, table: tableReducer(done.table, { type: 'nextTurn' }) };
    expect(at(next, 'v1')).toMatchObject({ integrity: 5, cunning: 5, strength: 5 });
  });

  it('gives no +1 to a [Vid] personnel that comes into play after the use', () => {
    const done = run(run(start(), { type: 'useOrder', id: 'fo', order: 0, ids: ['cap'] }), { type: 'effectStep' });
    const late = vid('v3');
    const withLate = {
      ...done,
      table: { ...done.table, missions: done.table.missions.map((s, i) => (i === 0 ? { ...s, awayTeam: [...s.awayTeam, late] } : s)) },
    };
    expect(at(withLate, 'v3')).toMatchObject({ integrity: 5, cunning: 5, strength: 5 });
  });
});
