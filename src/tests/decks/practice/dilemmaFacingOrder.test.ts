// Issue #3299 (batch 6a of #3184): the reveal and the facing of a dilemma keep their order after their move into the
// modules `dilemmaRevealed` and `dilemmaFacing`, so a saved offer's address `{ kind, n }` (#3260) finds the same event,
// and the entry keeps its last event, whose step the timing reads (`stepOfEvents`). Each case compares the live loop
// (`gameEventsOf`) with the frozen `legacyGameEventsOf`, kind by kind. The cards are invented.
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { legacyGameEventsOf } from '../../../app/decks/practice/savedTargetMigration';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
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

// Slot 0, Home Base, holds the ship Courier with Ann aboard and Bea and Gus in the away team; slot 1, Far Rock, holds
// the dilemma Old Trouble beneath it. The discard pile holds the killed personnel.
const table = (extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: [mission('m0', 'Home Base', 'p'), mission('m1', 'Far Rock', 's')][i] ?? null,
    ships: i === 0 ? [ship('s0', 'Courier', [person('ann', 'Ann')])] : [],
    awayTeam: i === 0 ? [person('bea', 'Bea'), person('gus', 'Gus')] : [],
    underMission: i === 1 ? [dilemma('x1', 'Old Trouble')] : [],
  })),
  discard: [person('cal', 'Cal'), person('dee', 'Dee')],
  ...extra,
});

const facing = (): TableState =>
  table({
    attempt: { missionIndex: 0, phase: 'face' } as TableState['attempt'],
    dilemmaStack: [dilemma('d1', 'New Trouble')],
  });

const entry = (e: Record<string, unknown>): RecordEntry => ({ turn: 2, segment: 'orders', ...e }) as unknown as RecordEntry;
const previous = entry({ kind: 'segment', to: 'orders' });

const KINDS = [
  'dilemmaRevealed',
  'dilemmaResolved',
  'facingDilemma',
  'stopped',
  'killed',
  'brigged',
  'commandLost',
  'removedFromGame',
  'dilemmaOvercome',
] as const;

/** The events of each kind, in order. */
const byKind = (events: GameEvent[]) => Object.fromEntries(KINDS.map((kind) => [kind, events.filter((e) => e.kind === kind)]));

/** Asserts that the live loop and the frozen order give the same events of each kind, in the same order, and the same last event. */
function sameOrder(e: RecordEntry, t: TableState): GameEvent[] {
  const live = gameEventsOf(e, t, previous);
  const legacy = legacyGameEventsOf(e, t, previous);
  expect(byKind(live)).toEqual(byKind(legacy));
  expect(live[live.length - 1]).toEqual(legacy[legacy.length - 1]);
  return live;
}

describe('the order of the reveal and the facing of a dilemma, after their move (#3299)', () => {
  it('a Resolve whose ops stop and kill, with a prevent nested in its uses, and whose dilemma is overcome', () => {
    const live = sameOrder(
      entry({
        kind: 'dilemmaResolved',
        dilemma: 'Old Trouble',
        dilemmaId: 'x1',
        went: 'goes under Far Rock',
        ops: [
          { op: 'kill', cards: ['Cal'] },
          { op: 'stop', cards: ['Bea'] },
        ],
        uses: [{ prevented: { op: 'kill', cards: ['Gus'], instead: 'stop' } }],
      }),
      table(),
    );
    expect(live.map((e) => e.kind)).toEqual(['dilemmaResolved', 'killed', 'stopped', 'stopped', 'dilemmaOvercome']);
    expect(live[live.length - 1].step).toBe('dilemma.overcome');
  });

  it('a Resolve in progress while the table still faces its dilemma: the moment of the facing, then its parts', () => {
    const live = sameOrder(
      entry({ kind: 'dilemmaResolved', dilemma: 'New Trouble', dilemmaId: 'd1', progress: 1, ops: [{ op: 'stop', cards: ['Bea'] }] }),
      facing(),
    );
    expect(live.map((e) => e.kind)).toEqual(['facingDilemma', 'stopped']);
    expect(live[live.length - 1].step).toBe('stopped');
  });

  it('a flip that reveals a dilemma whose placed hooks stop a personnel: the step stays the stop’s', () => {
    const live = sameOrder(
      entry({ kind: 'flip', cards: [{ name: 'New Trouble', face: 'up' }], hooks: [{ by: 'Old Trouble', cards: ['Bea'] }] }),
      facing(),
    );
    expect(live.map((e) => e.kind)).toEqual(['dilemmaRevealed', 'stopped']);
    expect(live[live.length - 1].step).toBe('stopped');
  });
});
