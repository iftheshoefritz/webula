import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { placeShipMissionsOf, shipAboardOf } from '../../../app/decks/practice/orders';
import { orderModelsOf } from '../../../lib/orderModels';
import { draftOf } from '../../../lib/cardDrafts';
import type { PlaceInstruction, ShipRowTo } from '../../../lib/effectSteps';

// Issue #2021: the cost "return this personnel to his owner's hand" and the step "place that ship at your mission".
// Invented personnel, ships and missions, under the titles of the three orders.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '4', affiliation: 'federation' });
const ship = (id: string, crew: CardInstance[]) =>
  ({ ...card(id, { type: 'ship', name: `ship ${id}`, originalName: `Ship ${id}`, cost: '3', range: '8' }), crew }) as CardInstance;
const mission = (i: number, quadrant: string, missiontype: string) =>
  card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, quadrant, missiontype, span: '2' });
const event = (id: string) => card(id, { type: 'event', name: `event ${id}`, originalName: `Event ${id}`, cost: '1' });

const GEORDI = person('geordi', 'Geordi La Forge Battleship Engineer');
const HARRY = person('harry', 'Harry Kim Diligent Ensign');
const BRUNT = person('brunt', 'Brunt FCA Liquidator');
const MATE = person('mate', 'Crew Mate');

// Mission 0 an [AQ] planet, 1 a [DQ] space mission with the ship, 2 a [DQ] planet, 3 a [DQ] space mission, 4 none.
const MISSIONS = [mission(0, 'a', 'p'), mission(1, 'd', 's'), mission(2, 'd', 'p'), mission(3, 'd', 's'), null];

function table(crew: CardInstance[], awayTeam: CardInstance[] = [], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: MISSIONS[i] ?? null,
      ships: i === 1 ? [ship('ship', crew)] : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const shipSlot = (t: TableState) => t.missions.findIndex((m) => m.ships.some((s) => s.id === 'ship'));
const crewOf = (t: TableState) =>
  t.missions
    .flatMap((m) => m.ships)
    .find((s) => s.id === 'ship')
    ?.crew?.map((c) => c.id);

// The ship rows of the verb place (#2347), the destination of each order's step.
const geordiStep = (orderModelsOf('Geordi La Forge Battleship Engineer')[0].steps[0] as PlaceInstruction).to as ShipRowTo;
const harryStep = (orderModelsOf('Harry Kim Diligent Ensign')[0].steps[0] as PlaceInstruction).to as ShipRowTo;

describe('the cost "return this personnel to hand" and the step "place that ship" (#2021): Geordi La Forge', () => {
  it('returns him to hand, then places the ship he was aboard at the picked mission with its crew, in one entry and one undo', () => {
    const start = initialGameState(table([GEORDI, MATE]));
    expect(availableOrdersOf(start).map((o) => o.name)).toEqual(['Geordi La Forge Battleship Engineer']);
    const used = dispatch(start, { type: 'useOrder', id: 'geordi', order: 0 });
    expect(used.table.hand.map((c) => c.id)).toEqual(['geordi']);
    expect(crewOf(used.table)).toEqual(['mate']);
    expect(pendingOrderOf(used)?.ship).toBe('ship');
    // "Your mission": every mission with a card but the one the ship is at.
    expect(placeShipMissionsOf(used.table, geordiStep, 'ship')).toEqual([0, 2, 3]);
    // The slot the ship is at, a slot with no mission, and no slot are refused.
    expect(dispatch(used, { type: 'effectStep', missionIndex: 1 })).toBe(used);
    expect(dispatch(used, { type: 'effectStep', missionIndex: 4 })).toBe(used);
    expect(dispatch(used, { type: 'effectStep' })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', missionIndex: 0 });
    expect(shipSlot(done.table)).toBe(0);
    expect(crewOf(done.table)).toEqual(['mate']);
    // A placement is no move: it uses no Range.
    expect(done.table.rangeUsed).toBeUndefined();
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.log).toHaveLength(1);
    expect(lastText(done)).toBe(
      "Used Geordi La Forge Battleship Engineer's order: returned Geordi La Forge Battleship Engineer to hand, placed Ship ship at Mission 0 (condition not checked)",
    );
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.log).toEqual([]);
  });

  it('keeps the Range the ship used before', () => {
    const used = dispatch(initialGameState(table([GEORDI], [], { rangeUsed: { ship: 3 } })), { type: 'useOrder', id: 'geordi', order: 0 });
    expect(dispatch(used, { type: 'effectStep', missionIndex: 3 }).table.rangeUsed).toEqual({ ship: 3 });
  });

  it('places no ship when he was aboard none', () => {
    const used = dispatch(initialGameState(table([MATE], [GEORDI])), { type: 'useOrder', id: 'geordi', order: 0 });
    expect(shipAboardOf(used.table, 'geordi')).toBeUndefined();
    expect(pendingOrderOf(used)?.ship).toBeUndefined();
    expect(dispatch(used, { type: 'effectStep', missionIndex: 2 })).toBe(used);
    const done = dispatch(used, { type: 'effectStep' });
    expect(shipSlot(done.table)).toBe(1);
    expect(lastText(done)).toBe(
      "Used Geordi La Forge Battleship Engineer's order: returned Geordi La Forge Battleship Engineer to hand, placed no ship (condition not checked)",
    );
  });

  it('reads back a restored log the same', () => {
    const used = dispatch(initialGameState(table([GEORDI, MATE])), { type: 'useOrder', id: 'geordi', order: 0 });
    const done = dispatch(used, { type: 'effectStep', missionIndex: 2 });
    const restored = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(logEntryText(restored)).toBe(logEntryText(done.log[0]));
    // A malformed place record is no record of the order's steps.
    const broken = { ...restored, effect: { ...restored.effect, steps: [{ step: 'place', ship: 'Ship ship' }] } };
    expect(logEntryText(broken)).toBe(
      "Used Geordi La Forge Battleship Engineer's order: returned Geordi La Forge Battleship Engineer to hand",
    );
  });
});

describe('the place of Harry Kim Diligent Ensign (#2021): one of your [DQ] space missions', () => {
  it('offers only the other [DQ] space missions', () => {
    const used = dispatch(initialGameState(table([HARRY, MATE])), { type: 'useOrder', id: 'harry', order: 0 });
    expect(placeShipMissionsOf(used.table, harryStep, 'ship')).toEqual([3]);
    expect(dispatch(used, { type: 'effectStep', missionIndex: 2 })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', missionIndex: 3 });
    expect(shipSlot(done.table)).toBe(3);
    expect(done.table.hand.map((c) => c.id)).toEqual(['harry']);
  });
});

describe('Brunt FCA Liquidator (#2021): return him to hand to destroy an event', () => {
  it('returns him to hand and destroys an event in play', () => {
    const start = initialGameState(table([BRUNT], [], { core: [event('e1')] }));
    const used = dispatch(start, { type: 'useOrder', id: 'brunt', order: 0 });
    expect(used.table.hand.map((c) => c.id)).toEqual(['brunt']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    const done = dispatch(used, { type: 'effectStep', ids: ['e1'] });
    expect(done.table.discard.map((c) => c.id)).toEqual(['e1']);
    expect(lastText(done)).toBe(
      "Used Brunt FCA Liquidator's order: returned Brunt FCA Liquidator to hand, destroyed Event e1 (condition not checked)",
    );
    expect(dispatch(done, { type: 'undo' }).table).toBe(start.table);
  });
});

describe('the draft of the cost (#2021)', () => {
  it('reads "return this personnel to his owner\'s hand" and "return him to his owner\'s hand"', () => {
    expect(draftOf('order', "Order - Return this personnel to his owner's hand to draw two cards.")?.row).toMatchObject({
      cost: [{ kind: 'return', of: { kind: 'thisCard' } }],
    });
    expect(draftOf('order', "Order - Return him to his owner's hand to draw two cards.")?.row).toMatchObject({
      cost: [{ kind: 'return', of: { kind: 'thisCard' } }],
    });
  });
});
