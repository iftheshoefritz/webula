// Issue #2612 (part of #2361). Transwarp Conduit: "Move your ship at {Grid 986} or {Unicomplex} to any mission. (No
// Range is required or used.)" An order of the hand: its use plays it, and the move is a place to the ship row, so it
// uses no Range (2. Execute Orders › Order – Move a Ship, p. 10). The interrupt and the missions' card titles are the
// published ones; every other card is invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { orderModelsOf } from '../../../lib/orderModels';
import { abilityOfClause } from '../../../lib/modelCoverage';
import { cardDefinitionOf } from '../../../lib/cards';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TEXT = 'Move your ship at {Grid 986} or {Unicomplex} to any mission. (No Range is required or used.)';

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const CONDUIT = card('tc', { type: 'interrupt', name: 'transwarp conduit', originalName: 'Transwarp Conduit', cost: '0', gametext: TEXT });
const person = (id: string) =>
  card(id, { type: 'personnel', name: `invented ${id}`, originalName: `Invented ${id}`, integrity: '5', cunning: '5', strength: '5' });
const ship = (id: string, crew: CardInstance[]): CardInstance => ({
  ...card(id, { type: 'ship', name: `invented ship ${id}`, originalName: `Invented Ship ${id}`, range: '7' }),
  crew,
});
// The card data's `title` column holds the card title, "Grid 986" of "Grid 986 Destroy Transwarp Hub".
const mission = (id: string, name: string, title: string, missiontype = 'S') =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, title, missiontype });

// Grid 986 at slot 0, Unicomplex at slot 1, invented missions at 2 to 4.
const MISSIONS = [
  mission('m0', 'Grid 986 Destroy Transwarp Hub', 'Grid 986'),
  mission('m1', 'Unicomplex Root of the Hive Mind', 'Unicomplex', 'H'),
  mission('m2', 'Invented Planet', 'Invented Planet', 'P'),
  mission('m3', 'Invented Space', 'Invented Space'),
  mission('m4', 'Invented Other', 'Invented Other', 'P'),
];

function start(ships: Record<number, CardInstance[]>, over: Partial<TableState> = {}) {
  const t: TableState = {
    ...initialTableState,
    segment: 'orders',
    hand: [CONDUIT],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: MISSIONS[i] ?? null,
      ships: ships[i] ?? [],
      awayTeam: [],
      underMission: [],
    })),
    ...over,
  };
  return initialGameState(t);
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const slotOf = (state: GameState, id: string) => state.table.missions.findIndex((s) => s.ships.some((c) => c.id === id));

describe('Transwarp Conduit (#2612)', () => {
  it('quotes its text as an order of the hand with one place of a ship', () => {
    const [row] = orderModelsOf('Transwarp Conduit');
    expect(row.text).toBe(TEXT);
    expect(row.steps).toHaveLength(1);
    expect(abilityOfClause(cardDefinitionOf('Transwarp Conduit')!, TEXT)).toBeDefined();
  });

  it.each([
    [0, 'Grid 986'],
    [1, 'Unicomplex'],
  ])('moves a staffed ship at %s (%s) to a picked mission with no Range used, and the interrupt to the discard pile', (at) => {
    const s = start({ [at]: [ship('sh', [person('p')])], 3: [ship('far', [person('q')])] }, { rangeUsed: { sh: 3 } });
    expect(availableOrdersOf(s).some((o) => o.instance.id === 'tc')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'tc', order: 0 });
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('place');
    // A ship at another mission, and the ship's own mission, are refused.
    expect(run(used, { type: 'effectStep', shipId: 'far', missionIndex: 2 })).toBe(used);
    expect(run(used, { type: 'effectStep', shipId: 'sh', missionIndex: at })).toBe(used);
    const done = run(used, { type: 'effectStep', shipId: 'sh', missionIndex: 4 });
    expect(pendingOrderOf(done)).toBeNull();
    expect(slotOf(done, 'sh')).toBe(4);
    expect(done.table.missions[4].ships[0].crew?.map((c) => c.id)).toEqual(['p']);
    expect(done.table.rangeUsed).toEqual({ sh: 3 });
    expect(done.table.hand).toEqual([]);
    expect(done.table.discard.map((c) => c.id)).toContain('tc');
    expect(logEntryText(done.log[0])).toContain('placed Invented Ship sh at Invented Other');
  });

  it('refuses an unstaffed ship, and has no effect with no staffed ship at Grid 986 or Unicomplex', () => {
    const s = start({ 0: [ship('empty', [])], 3: [ship('far', [person('q')])] });
    const used = run(s, { type: 'useOrder', id: 'tc', order: 0 });
    expect(run(used, { type: 'effectStep', shipId: 'empty', missionIndex: 2 })).toBe(used);
    const done = run(used, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(slotOf(done, 'empty')).toBe(0);
    expect(slotOf(done, 'far')).toBe(3);
  });
});
