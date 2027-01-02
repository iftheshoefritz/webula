// Issue #3301 (batch 7 of #3184): the overcomes of one entry keep their order after their move into the module
// `dilemmaOvercome`, so a saved offer's address `{ kind, n }` (#3260) finds the same event, and the entry keeps its last
// event, whose step the timing reads (`stepOfEvents`). Each case compares the live loop (`gameEventsOf`) with the frozen
// `legacyGameEventsOf`. The cards are invented.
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
const mission = (id: string, name: string, missiontype: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a', span: '2' });
const dilemma = (id: string, name: string) => card(id, { type: 'dilemma', name: name.toLowerCase(), originalName: name });
const event = (id: string, name: string) => card(id, { type: 'interrupt', name: name.toLowerCase(), originalName: name, cost: '0' });

// Slot 0, Home Base, holds Bea in the away team; slot 1, Far Rock, holds the dilemmas Old Trouble, Odd Trouble and
// Last Trouble beneath it. The discard pile holds the killed and discarded cards.
const table = (extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: [mission('m0', 'Home Base', 'p'), mission('m1', 'Far Rock', 's')][i] ?? null,
    ships: [],
    awayTeam: i === 0 ? [person('bea', 'Bea')] : [],
    underMission: i === 1 ? [dilemma('x1', 'Old Trouble'), dilemma('x2', 'Odd Trouble'), dilemma('x3', 'Last Trouble')] : [],
  })),
  discard: [person('cal', 'Cal'), event('top', 'Top Card'), event('int', 'Snap Decision')],
  ...extra,
});

const entry = (e: Record<string, unknown>): RecordEntry => ({ turn: 2, segment: 'orders', ...e }) as unknown as RecordEntry;
const effect = (...steps: Record<string, unknown>[]): PlayEffectRecord => ({ steps: steps as unknown as EffectStepRecord[] });
const previous = entry({ kind: 'segment', to: 'orders' });

const overcomes = (events: GameEvent[]) => events.filter((e) => e.kind === 'dilemmaOvercome');

/** Asserts that the live loop and the frozen order give the same overcomes, in the same order, and the same last event. */
function sameOrder(e: RecordEntry, t: TableState = table()): GameEvent[] {
  const live = gameEventsOf(e, t, previous);
  const legacy = legacyGameEventsOf(e, t, previous);
  expect(overcomes(live)).toEqual(overcomes(legacy));
  expect(live[live.length - 1]).toEqual(legacy[legacy.length - 1]);
  return live;
}

describe('the order of the overcomes of one entry, after their move (#3301)', () => {
  it('a trigger whose exchange transfers an overcome, with a 3.b prevent’s overcome and a placed dilemma’s kill', () => {
    const live = sameOrder(
      entry({
        kind: 'triggerUsed',
        target: { entry: 0, source: 'int', row: 0, event: { kind: 'aboutToOvercome', n: 0 } },
        card: 'Snap Decision',
        cost: { killedPersonnel: ['Cal'], discardedTop: ['Top Card'] },
        placedDilemma: { killed: ['Cal'] },
        effect: effect(
          { step: 'exchangeDilemma', card: 'New Trouble', took: 'Last Trouble', mission: 'Far Rock' },
          { step: 'unrevealedDilemma', card: 'Odd Trouble', mission: 'Far Rock', to: 'overcome' },
        ),
      }),
    );
    expect(overcomes(live).map((e) => e.kind === 'dilemmaOvercome' && [e.dilemma.id, e.how, e.prevented])).toEqual([
      ['x3', 'exchanged', undefined],
      ['x2', 'faced', 'Snap Decision'],
    ]);
  });

  it('an attempt that failed, after the dilemmas Attempt done overcame: the fail and its stop come last', () => {
    const live = sameOrder(
      entry({
        kind: 'attemptEnded',
        mission: 'Far Rock',
        moved: ['Odd Trouble', 'Last Trouble'],
        failed: true,
        involved: ['Bea'],
        involvedIds: ['bea'],
        stopped: ['Bea'],
      }),
    );
    expect(live.map((e) => e.kind)).toEqual(['dilemmaOvercome', 'dilemmaOvercome', 'attemptFailed', 'stopped']);
    expect(overcomes(live).map((e) => e.kind === 'dilemmaOvercome' && [e.dilemma.id, e.how])).toEqual([
      ['x2', 'noOneLeft'],
      ['x3', 'noOneLeft'],
    ]);
  });

  it('a solo overcome by hand: the move of a seen dilemma from the stack ends on the overcome', () => {
    const facing = table({ attempt: { missionIndex: 1, phase: 'face' } as TableState['attempt'] });
    const live = sameOrder(
      entry({
        kind: 'move',
        moves: [{ from: { kind: 'dilemmaStack' }, to: { kind: 'underMission', mission: 'Far Rock' }, cards: ['Last Trouble'] }],
      }),
      facing,
    );
    expect(live[live.length - 1]).toMatchObject({ kind: 'dilemmaOvercome', how: 'faced', step: 'dilemma.overcome' });
  });
});
