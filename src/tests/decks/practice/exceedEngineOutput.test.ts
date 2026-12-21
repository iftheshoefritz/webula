// Issue #2559 (part 3 of #2473). Exceed Engine Output: "Order - Move your ship with your Engineer aboard to a space
// mission, then place this event on that ship. Damage - This ship is Weapons -2 and Shields -2." The move is a place to
// the ship row, so it uses no Range. The event is the published card; every other card is invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const EXCEED = card('eeo', {
  type: 'event',
  name: 'exceed engine output',
  originalName: 'Exceed Engine Output',
  gametext:
    'Plays in your core. Order - Move your ship with your Engineer aboard to a space mission, then place this event on that ship. Damage - This ship is Weapons -2 and Shields -2.',
});
const person = (id: string, skills = '') =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    skills,
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const ship = (id: string, crew: CardInstance[]): CardInstance => ({
  ...card(id, { type: 'ship', name: `invented ship ${id}`, originalName: `Invented Ship ${id}`, range: '7', weapons: '6', shields: '6' }),
  crew,
});
const mission = (i: number, type: 'S' | 'P') =>
  card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: type });

// Mission 0 and 2 are space missions, 1 a planet: the ship with the Engineer is at mission 0, another ship at 1.
function start(ships: CardInstance[] = [ship('sh', [person('eng', 'Engineer')])], other: CardInstance[] = [ship('plain', [person('p')])]) {
  const types: ('S' | 'P')[] = ['S', 'P', 'S', 'P', 'P'];
  const t: TableState = {
    ...initialTableState,
    segment: 'orders',
    core: [EXCEED],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: mission(i, types[i] ?? 'P'),
      ships: i === 0 ? ships : i === 1 ? other : [],
      awayTeam: [],
      underMission: [],
    })),
  };
  return initialGameState(t);
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const shipOf = (state: GameState, id: string) => state.table.missions.flatMap((s) => s.ships).find((c) => c.id === id)!;
const slotOf = (state: GameState, id: string) => state.table.missions.findIndex((s) => s.ships.some((c) => c.id === id));

describe("Exceed Engine Output's order (#2559)", () => {
  it('moves the ship with an Engineer aboard to a space mission with no Range used, and the event onto it', () => {
    const s = start();
    expect(availableOrdersOf(s).some((o) => o.instance.id === 'eeo')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'eeo', order: 0 });
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('place');
    // The ship with no Engineer aboard, the planet mission and the ship's own mission are refused.
    expect(run(used, { type: 'effectStep', shipId: 'plain', missionIndex: 2 })).toBe(used);
    expect(run(used, { type: 'effectStep', shipId: 'sh', missionIndex: 1 })).toBe(used);
    expect(run(used, { type: 'effectStep', shipId: 'sh', missionIndex: 0 })).toBe(used);
    const done = run(used, { type: 'effectStep', shipId: 'sh', missionIndex: 2 });
    expect(pendingOrderOf(done)).toBeNull();
    expect(slotOf(done, 'sh')).toBe(2);
    expect(done.table.rangeUsed ?? {}).toEqual({});
    expect(done.table.core).toEqual([]);
    expect(shipOf(done, 'sh').placedOn?.map((c) => c.id)).toEqual(['eeo']);
    // The Damage row: Weapons -2 and Shields -2 while the event is on the ship.
    expect(shipAttributesOnTable(done.table, shipOf(done, 'sh'))).toEqual({ weapons: 4, shields: 4 });
    expect(isRecordEntry(JSON.parse(JSON.stringify(done.log[0])))).toBe(true);
    expect(logEntryText(done.log[0])).toBe(
      "Used Exceed Engine Output's order: placed Invented Ship sh at Mission 2, placed Exceed Engine Output on Invented Ship sh",
    );
  });

  it('has no effect with no ship with an Engineer aboard: the event stays in the core', () => {
    const s = start([ship('sh', [person('p2')])]);
    const used = run(s, { type: 'useOrder', id: 'eeo', order: 0 });
    const done = run(used, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(slotOf(done, 'sh')).toBe(0);
    expect(done.table.core.map((c) => c.id)).toEqual(['eeo']);
    expect(logEntryText(done.log[0])).toBe("Used Exceed Engine Output's order: placed no ship");
  });
});
