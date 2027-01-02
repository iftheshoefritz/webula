// Issue #3297 (batch 4 of #3184): the stops, kills and unstops of one entry keep their order within each kind after
// their move into the module `personnelRemoved`, so a saved offer's address `{ kind, n }` (#3260) finds the same event.
// Each case is an entry that gives these kinds from more than one source (its cost, a prevent, its effect's records, a
// combat's end), and compares the live loop (`gameEventsOf`) with the frozen `legacyGameEventsOf`, kind by kind. A
// completion's kill and a reveal's stop also keep the entry's step. The cards are invented.
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { legacyGameEventsOf } from '../../../app/decks/practice/savedTargetMigration';
import type { EffectStepRecord, PlayEffectRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import type { GameEvent } from '../../../lib/triggers/model';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation: 'federation' });
const ship = (id: string, name: string, crew: CardInstance[] = []) =>
  card(id, { type: 'ship', name: name.toLowerCase(), originalName: name, cost: '3', range: '9', affiliation: 'federation' }, { crew });
const mission = (id: string, name: string, missiontype: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a', span: '2' });
const dilemma = (id: string, name: string) => card(id, { type: 'dilemma', name: name.toLowerCase(), originalName: name });
const event = (id: string, name: string) => card(id, { type: 'interrupt', name: name.toLowerCase(), originalName: name, cost: '0' });

// Slot 0, Home Base, holds the ship Courier with Ann and Fay aboard and Bea and Gus in the away team; slot 1, Far Rock,
// holds the ship Runner. The discard pile holds the killed personnel.
const table = (extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: [mission('m0', 'Home Base', 'p'), mission('m1', 'Far Rock', 's')][i] ?? null,
    ships: [[ship('s0', 'Courier', [person('ann', 'Ann'), person('fay', 'Fay')])], [ship('s1', 'Runner')]][i] ?? [],
    awayTeam: i === 0 ? [person('bea', 'Bea'), person('gus', 'Gus')] : [],
    underMission: [],
  })),
  discard: [person('cal', 'Cal'), person('dee', 'Dee'), person('eve', 'Eve'), person('hal', 'Hal'), event('int', 'Snap Decision')],
  ...extra,
});

const entry = (e: Record<string, unknown>): RecordEntry => ({ turn: 2, segment: 'orders', ...e }) as unknown as RecordEntry;
const effect = (...steps: Record<string, unknown>[]): PlayEffectRecord => ({ steps: steps as unknown as EffectStepRecord[] });
const previous = entry({ kind: 'segment', to: 'orders' });

const KINDS = ['stopped', 'killed', 'unstopped'] as const;

/** The events of each kind of the family, in order, each as its kind and the names of its cards. */
const byKind = (events: GameEvent[]) =>
  Object.fromEntries(
    KINDS.map((kind) => [kind, events.filter((e) => e.kind === kind).map((e) => ('cards' in e ? (e.cards ?? []).map((c) => c.name) : []))]),
  );

/** Asserts that the live loop and the frozen order give the same events of each kind, in the same order. */
function sameOrder(e: RecordEntry, t: TableState = table()): GameEvent[] {
  const live = gameEventsOf(e, t, previous);
  expect(byKind(live)).toEqual(byKind(legacyGameEventsOf(e, t, previous)));
  return live;
}

const combat = [
  { step: 'combat', missionIndex: 0, involved: ['gus'], cards: ['Gus'] },
  { step: 'combatResult', missionIndex: 0, result: 'won', total: 5, opponent: 3 },
  { step: 'combatEnd', missionIndex: 0, cards: ['Gus'] },
];

describe('the order of the stops and kills of one entry, after their move (#3297)', () => {
  it('an order with a cost kill and a cost stop, whose effect stops its users, ends a combat and kills', () => {
    const order = entry({
      kind: 'orderUsed',
      id: 'int',
      card: 'Snap Decision',
      order: 0,
      played: 'discarded',
      cost: { killedPersonnel: ['Cal'], stopped: ['Bea'] },
      effect: effect({ step: 'stopUsers', cards: ['Ann'] }, ...combat, { step: 'kill', cards: ['Dee'] }),
    });
    const live = sameOrder(order);
    expect(byKind(live)).toEqual({ stopped: [['Bea'], ['Ann'], ['Gus']], killed: [['Cal'], ['Dee']], unstopped: [] });
  });

  it('a trigger with a cost kill, a stop and a kill instead, and an effect that stops and kills', () => {
    const base = {
      kind: 'triggerUsed',
      target: { entry: 0, source: 'int', row: 0, event: { kind: 'played', n: 0 } },
      card: 'Snap Decision',
      cost: { killedPersonnel: ['Cal'] },
      placedDilemma: { killed: ['Hal'] },
      effect: effect({ step: 'stopUsers', cards: ['Fay'] }, { step: 'kill', cards: ['Eve'] }),
    };
    const stop = sameOrder(entry({ ...base, prevented: { op: 'kill', cards: ['Bea'], instead: 'stop' } }));
    expect(byKind(stop)).toEqual({ stopped: [['Bea'], ['Fay']], killed: [['Cal'], ['Eve'], ['Hal']], unstopped: [] });
    const kill = sameOrder(
      entry({ ...base, prevented: { op: 'stop', cards: ['Bea'], instead: 'killRandomPresent', killedInstead: ['Dee'] } }),
    );
    expect(byKind(kill)).toEqual({ stopped: [['Fay']], killed: [['Cal'], ['Dee'], ['Eve'], ['Hal']], unstopped: [] });
  });

  it('an order’s effect that unstops, stops its users and ends a combat', () => {
    const live = sameOrder(
      entry({
        kind: 'orderEffect',
        target: 0,
        card: 'Snap Decision',
        effect: effect({ step: 'unstop', cards: ['Ann'] }, { step: 'stopUsers', cards: ['Bea'] }, ...combat),
      }),
    );
    expect(byKind(live)).toEqual({ stopped: [['Bea'], ['Gus']], killed: [], unstopped: [['Ann']] });
  });

  it('a completion with a kill, and a reveal with a hook’s stop: the step stays the kill’s and the stop’s', () => {
    const completed = sameOrder(entry({ kind: 'missionCompleted', mission: 'Home Base', completed: true, effect: { killed: ['Cal'] } }));
    expect(completed.map((e) => e.kind)).toEqual(['missionCompleted', 'killed']);
    expect(completed[completed.length - 1].step).toBe('killed');

    const facing = table({
      attempt: { missionIndex: 0, phase: 'face' } as TableState['attempt'],
      dilemmaStack: [dilemma('d1', 'New Trouble')],
    });
    const flip = sameOrder(
      entry({ kind: 'flip', cards: [{ name: 'New Trouble', face: 'up' }], hooks: [{ by: 'Old Trouble', cards: ['Bea'] }] }),
      facing,
    );
    expect(flip.map((e) => e.kind)).toEqual(['dilemmaRevealed', 'stopped']);
    expect(flip[flip.length - 1].step).toBe('stopped');
  });
});
