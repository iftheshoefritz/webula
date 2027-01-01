// Issue #2347 (part 7c of #2297): the kills and the status in play on the primitives. "Destroy an event." and Azetbur's
// three events are the verb destroy with the selector `eventsInPlay`; Ba'ku Planet's picked kill is the kill verb's
// moves (`killMoves`); unstop is the set primitive with `stopped: false`; Geordi La Forge's "place that ship at your
// mission" is the verb place, the cost's ship to a mission's ship row. Each keeps the record its one-card kind wrote, so
// a saved game reads the same, and emits its own event. The cards are invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { runPlace, placeRecordName } from '../../../app/decks/practice/game/instructions/place';
import type { EffectStepRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { runUnstop } from '../../../app/decks/practice/game/instructions/unstop';
import { killMoves } from '../../../app/decks/practice/game/toDiscardPile';
import { runDestroy } from '../../../app/decks/practice/game/instructions/destroy';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { destroyEventCandidates, placeShipMissionsOf } from '../../../app/decks/practice/orders';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { destroyEvent, destroyEvents, isAutomaticInstruction, placeShip, unstop, type ShipRowTo } from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';
import { TIMING_EVENTS } from '../../../lib/cards/model';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, extra: Partial<CardInstance> = {}, row: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The core holds the event ev with on1 placed on it, and the event ev2; mission 1's ship row holds the ship sh with the
// stopped personnel p1 and p2 aboard; mission 0's away team the stopped personnel p3.
const table = (): TableState => ({
  ...initialTableState,
  segment: 'orders',
  core: [card('ev', 'event', { placedOn: [card('on1', 'equipment')] }), card('ev2', 'event')],
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i < 3 ? card(`m${i}`, 'mission', {}, { quadrant: 'a', missiontype: 'p' }) : null,
    ships:
      i === 1
        ? [card('sh', 'ship', { crew: [card('p1', 'personnel', { stopped: true }), card('p2', 'personnel', { stopped: true })] })]
        : [],
    awayTeam: i === 0 ? [card('p3', 'personnel', { stopped: true })] : [],
    underMission: [],
  })),
});

const used = (record: EffectStepRecord): RecordEntry => ({
  kind: 'triggerUsed',
  turn: 1,
  target: { entry: 0, source: 'ev', row: 0, event: { kind: 'played', n: 0 } },
  card: 'ev',
  effect: { steps: [record] },
});
const eventsOf = (record: EffectStepRecord, t: TableState, kind: string) => gameEventsOf(used(record), t).filter((e) => e.kind === kind);

describe('the verbs of the kills and the status in play (#2347)', () => {
  it('are rows of a selector of their verb, and keep the record names of the kinds they replaced', () => {
    expect(destroyEvent()).toEqual({ kind: 'destroy', of: { kind: 'eventsInPlay' } });
    expect(destroyEvents(3, 'Assault events', [{ keywords: ['assault'] }])).toEqual({
      kind: 'destroy',
      of: { kind: 'eventsInPlay', exactly: { count: 3, test: [{ keywords: ['assault'] }], testText: 'Assault events' } },
    });
    expect(placeShip('your mission')).toEqual({ kind: 'place', of: { kind: 'costShip' }, to: { kind: 'shipRow', atText: 'your mission' } });
    // Each waits for the player's pick.
    expect(isAutomaticInstruction(destroyEvent())).toBe(false);
    expect(isAutomaticInstruction(placeShip('your mission'))).toBe(false);
    expect(recordStepName(destroyEvent())).toBe('destroy');
    expect(recordStepName(placeShip('your mission'))).toBe('place');
    expect(placeRecordName(placeShip('your mission'))).toBe('place');
    expect(recordStepName(unstop(2, 'personnel', [{}]))).toBe('unstop');
    expect(STEP_OF_EVENT.unstopped).toBe('unstopped');
    expect(TIMING_EVENTS).toContain('unstopped');
  });
});

describe('destroy of the events in play (#2014, #2282)', () => {
  it('destroys the picked event with the cards on it, and emits a destroy event', () => {
    const t = table();
    const ran = runDestroy(t, destroyEvent(), undefined, { ids: ['ev'], candidates: destroyEventCandidates(t) })!;
    expect(ids(ran.table.core)).toEqual(['ev2']);
    expect(ids(ran.table.discard)).toEqual(expect.arrayContaining(['ev', 'on1']));
    // With the card that was on it (#2959).
    expect(ran.record).toEqual({ step: 'destroy', cards: ['ev'], placedOn: [['on1']] });
    expect(eventsOf(ran.record, ran.table, 'destroyed')).toEqual([
      { kind: 'destroyed', cards: [{ id: 'ev', name: 'ev' }], placedOn: [[{ id: 'on1', name: 'on1' }]], step: 'cards.destroyed' },
    ]);
    expect(logEntryText(used(ran.record))).toContain('destroyed ev');
  });

  it('destroys exactly the count of events of the selector', () => {
    const t = table();
    const step = destroyEvents(2, 'events', [{ types: ['event'] }]);
    const candidates = destroyEventCandidates(t, [{ types: ['event'] }]);
    expect(runDestroy(t, step, undefined, { ids: ['ev'], candidates })).toBeNull();
    const ran = runDestroy(t, step, undefined, { ids: ['ev', 'ev2'], candidates })!;
    expect(ran.table.core).toEqual([]);
    expect(ran.record).toEqual({ step: 'destroy', cards: ['ev', 'ev2'], placedOn: [['on1'], []] });
  });

  it('refuses a pick that is not a candidate, or two events for one, and leaves the table unchanged', () => {
    const t = table();
    const candidates = destroyEventCandidates(t);
    expect(runDestroy(t, destroyEvent(), undefined, { ids: ['p1'], candidates })).toBeNull();
    expect(runDestroy(t, destroyEvent(), undefined, { ids: ['ev', 'ev2'], candidates })).toBeNull();
    expect(runDestroy(t, destroyEvent(), undefined, { ids: ['ev', 'ev'], candidates })).toBeNull();
    expect(runDestroy(t, destroyEvent(), undefined, { ids: [], candidates })).toBeNull();
  });

  it('destroys no event while none is in play, and emits none', () => {
    const t = { ...table(), core: [] };
    const ran = runDestroy(t, destroyEvent(), undefined, { ids: [], candidates: destroyEventCandidates(t) })!;
    expect(ran.table).toBe(t);
    expect(ran.record).toEqual({ step: 'destroy', cards: [] });
    expect(eventsOf(ran.record, ran.table, 'destroyed')).toEqual([]);
  });

  it('reads a record of the old shape, as a save from before the verb wrote it, with the same line and the event', () => {
    const t = { ...table(), core: [card('ev2', 'event')], discard: [card('ev', 'event')] };
    const saved = { step: 'destroy', cards: ['ev'] } as EffectStepRecord;
    expect(logEntryText(used(saved))).toContain('destroyed ev');
    expect(eventsOf(saved, t, 'destroyed')).toEqual([{ kind: 'destroyed', cards: [{ id: 'ev', name: 'ev' }], step: 'cards.destroyed' }]);
  });
});

describe("Ba'ku Planet's picked kill (#1909)", () => {
  it('is the moves of the kill verb to the discard pile, in the order picked', () => {
    expect(killMoves(['p2', 'p1'])).toEqual([
      { type: 'move', id: 'p2', to: 'discard' },
      { type: 'move', id: 'p1', to: 'discard' },
    ]);
    expect(killMoves([])).toEqual([]);
  });
});

describe('unstop on the set primitive (#2020, #2197)', () => {
  const step = unstop(2, 'personnel', [{ types: ['personnel'] }]);
  const candidatesOf = (t: TableState) => [t.missions[1].ships[0].crew![0], t.missions[1].ships[0].crew![1], t.missions[0].awayTeam[0]];

  it('unstops the picked personnel, and emits an unstop event', () => {
    const t = table();
    const ran = runUnstop(t, step, candidatesOf(t), ['p1', 'p3'])!;
    expect(ran.table.missions[1].ships[0].crew!.map((c) => [c.id, !!c.stopped])).toEqual([
      ['p1', false],
      ['p2', true],
    ]);
    expect(ran.table.missions[0].awayTeam[0].stopped).toBeFalsy();
    expect(ran.record).toEqual({ step: 'unstop', cards: ['p1', 'p3'] });
    expect(eventsOf(ran.record, ran.table, 'unstopped')).toEqual([
      {
        kind: 'unstopped',
        cards: [
          { id: 'p1', name: 'p1' },
          { id: 'p3', name: 'p3' },
        ],
        step: 'unstopped',
      },
    ]);
    expect(eventsOf(ran.record, ran.table, 'stopped')).toEqual([]);
    expect(logEntryText(used(ran.record))).toContain('unstopped p1 and p3');
  });

  it('refuses a pick past the count, twice the same card or a card that is no candidate, and leaves the table unchanged', () => {
    const t = table();
    expect(runUnstop(t, step, candidatesOf(t), ['p1', 'p2', 'p3'])).toBeNull();
    expect(runUnstop(t, step, candidatesOf(t), ['p1', 'p1'])).toBeNull();
    expect(runUnstop(t, step, candidatesOf(t), ['sh'])).toBeNull();
    expect(runUnstop(t, step, candidatesOf(t), 'p1')).toBeNull();
  });

  it('unstops no one on a pick of none, and emits no event', () => {
    const t = table();
    const ran = runUnstop(t, step, candidatesOf(t), [])!;
    expect(ran.table).toBe(t);
    expect(ran.record).toEqual({ step: 'unstop', cards: [] });
    expect(eventsOf(ran.record, ran.table, 'unstopped')).toEqual([]);
  });

  it('reads a record of the old shape with the same line, and gives the new event', () => {
    const t = { ...table() };
    const saved = { step: 'unstop', cards: ['p2'] } as EffectStepRecord;
    expect(logEntryText(used(saved))).toContain('unstopped p2');
    expect(eventsOf(saved, t, 'unstopped')).toEqual([{ kind: 'unstopped', cards: [{ id: 'p2', name: 'p2' }], step: 'unstopped' }]);
  });
});

describe("place of the cost's ship on a mission's ship row (#2021)", () => {
  const step = placeShip('your mission');
  const to = step.to as ShipRowTo;
  const pickOf = (t: TableState, missionIndex: unknown) => ({ ship: 'sh', missions: placeShipMissionsOf(t, to, 'sh'), missionIndex });

  it('places the ship with its crew at the picked mission, keeps the Range used, and emits a place event', () => {
    const t = { ...table(), rangeUsed: { sh: 3 } };
    const ran = runPlace(t, undefined, undefined, step, pickOf(t, 2))!;
    expect(ids(ran.table.missions[2].ships)).toEqual(['sh']);
    expect(ran.table.missions[2].ships[0].crew!.map((c) => c.id)).toEqual(['p1', 'p2']);
    expect(ran.table.rangeUsed).toEqual({ sh: 3 });
    expect(ran.record).toEqual({ step: 'place', ship: 'sh', mission: 'm2' });
    expect(eventsOf(ran.record, ran.table, 'placed')).toEqual([
      { kind: 'placed', cards: [{ id: 'sh', name: 'sh' }], to: 'shipRow', missionIndex: 2, step: 'cards.placed' },
    ]);
    expect(logEntryText(used(ran.record))).toContain('placed sh at m2');
  });

  it('refuses the mission the ship is at, a slot with no mission and no slot, and leaves the table unchanged', () => {
    const t = table();
    expect(runPlace(t, undefined, undefined, step, pickOf(t, 1))).toBeNull();
    expect(runPlace(t, undefined, undefined, step, pickOf(t, 4))).toBeNull();
    expect(runPlace(t, undefined, undefined, step, pickOf(t, undefined))).toBeNull();
    expect(runPlace(t, undefined, undefined, step, undefined)).toBeNull();
  });

  it('places no ship when the cost recorded none, and emits no event', () => {
    const t = table();
    const ran = runPlace(t, undefined, undefined, step, { ship: undefined, missions: [], missionIndex: undefined })!;
    expect(ran.table).toBe(t);
    expect(ran.record).toEqual({ step: 'place' });
    expect(eventsOf(ran.record, ran.table, 'placed')).toEqual([]);
    expect(logEntryText(used(ran.record))).toContain('placed no ship');
  });

  it('reads a record of the old shape with the same line, and gives the new event', () => {
    const t = runPlace(table(), undefined, undefined, step, pickOf(table(), 0))!.table;
    const saved = { step: 'place', ship: 'sh', mission: 'm0' } as EffectStepRecord;
    expect(logEntryText(used(saved))).toContain('placed sh at m0');
    expect(eventsOf(saved, t, 'placed')).toEqual([
      { kind: 'placed', cards: [{ id: 'sh', name: 'sh' }], to: 'shipRow', missionIndex: 0, step: 'cards.placed' },
    ]);
  });
});

describe('a saved order replays through the game reducer to the same table and record (#2347)', () => {
  const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
    gameReducer(game, withShuffleOrders(game.table, action, game.log));
  const person = (id: string, name: string) =>
    card(id, 'personnel', {}, { name: name.toLowerCase(), originalName: name, cost: '4', affiliation: 'federation' });

  it("Brunt FCA Liquidator's destroy writes the record of the kind it replaced", () => {
    const start = initialGameState({
      ...table(),
      missions: table().missions.map((m, i) =>
        i === 1 ? { ...m, ships: [{ ...m.ships[0], crew: [person('brunt', 'Brunt FCA Liquidator')] }] } : m,
      ),
    });
    const done = dispatch(dispatch(start, { type: 'useOrder', id: 'brunt', order: 0 }), { type: 'effectStep', ids: ['ev2'] });
    const entry = done.log[done.log.length - 1] as Extract<RecordEntry, { kind: 'orderUsed' }>;
    expect(entry.effect?.steps).toEqual([{ step: 'destroy', cards: ['ev2'] }]);
    expect(ids(done.table.discard)).toEqual(['ev2']);
    expect(gameEventsOf(entry, done.table).filter((e) => e.kind === 'destroyed')).toHaveLength(1);
  });

  it("Geordi La Forge Battleship Engineer's place writes the record of the kind it replaced", () => {
    const geordi = person('geordi', 'Geordi La Forge Battleship Engineer');
    const start = initialGameState({
      ...table(),
      missions: table().missions.map((m, i) => (i === 1 ? { ...m, ships: [{ ...m.ships[0], crew: [geordi] }] } : m)),
    });
    const done = dispatch(dispatch(start, { type: 'useOrder', id: 'geordi', order: 0 }), { type: 'effectStep', missionIndex: 0 });
    const entry = done.log[done.log.length - 1] as Extract<RecordEntry, { kind: 'orderUsed' }>;
    expect(entry.effect?.steps).toEqual([{ step: 'place', ship: 'sh', mission: 'm0' }]);
    expect(ids(done.table.missions[0].ships)).toEqual(['sh']);
    expect(gameEventsOf(entry, done.table).filter((e) => e.kind === 'placed')).toEqual([
      { kind: 'placed', cards: [{ id: 'sh', name: 'sh' }], to: 'shipRow', missionIndex: 0, step: 'cards.placed' },
    ]);
  });
});
