import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { eventModuleOf, eventModules } from '../../../app/decks/practice/game/events';
import { turnModule } from '../../../app/decks/practice/game/events/turn';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { timingOf } from '../../../app/decks/practice/timing';

// Issue #3303 (batch 9 of #3184): the game half of the turn family, its place in the registry, and the timing step of
// an entry, which does not depend on where the turn events sit among the entry's events. The cards are invented.

const rock: CardInstance = {
  id: 'rock',
  card: {
    collectorsinfo: 'rock',
    imagefile: 'rock',
    type: 'mission',
    name: 'rock',
    originalName: 'Rock',
    missiontype: 'p',
  } as CardInstance['card'],
  face: 'up',
};

const table: TableState = {
  ...initialTableState,
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? rock : null,
    ships: [],
    awayTeam: [],
    underMission: [],
  })),
};

const context = (previous?: RecordEntry) => ({ previous, recordEvents: () => [] });

const openingHand: RecordEntry = { kind: 'openingHand', turn: 1, segment: 'playAndDraw', count: 7 };
const intoOrders: RecordEntry = { kind: 'segment', turn: 1, segment: 'orders', to: 'orders' };
const intoDiscard: RecordEntry = { kind: 'segment', turn: 1, segment: 'discard', to: 'discard' };
const drawInDiscard: RecordEntry = { kind: 'draw', turn: 1, segment: 'discard', from: 'drawDeck', to: 'hand' };
const nextTurn: RecordEntry = { kind: 'nextTurn', turn: 2, segment: 'playAndDraw' };
// A placed dilemma's failure that begins the discard segment (`placedFailOf(...).beginDiscard`).
const failedIntoDiscard: RecordEntry = { kind: 'attemptEnded', turn: 1, segment: 'discard', mission: 'Rock', failed: true };

describe('the game half of the turn family (#3303)', () => {
  it("reads the opening hand's start of the first turn and of its play and draw", () => {
    expect(turnModule.fromEntry(openingHand, table, context())).toEqual([
      { kind: 'turnStarted', turn: 1, first: true },
      { kind: 'segmentStarted', segment: 'playAndDraw' },
    ]);
  });

  it('reads the next turn: the end of the segment left, the start of the turn and of its play and draw', () => {
    expect(turnModule.fromEntry(nextTurn, table, context(intoDiscard))).toEqual([
      { kind: 'segmentEnded', segment: 'discard' },
      { kind: 'turnStarted', turn: 2 },
      { kind: 'segmentStarted', segment: 'playAndDraw' },
    ]);
  });

  it('reads a change of segment, from play and draw before the first entry', () => {
    expect(turnModule.fromEntry(intoOrders, table, context())).toEqual([
      { kind: 'segmentEnded', segment: 'playAndDraw' },
      { kind: 'segmentStarted', segment: 'orders' },
    ]);
  });

  it('reads the end of the turn at the entry into discard alone', () => {
    expect(turnModule.fromEntry(intoDiscard, table, context(intoOrders))).toEqual([
      { kind: 'segmentEnded', segment: 'orders' },
      { kind: 'segmentStarted', segment: 'discard' },
      { kind: 'turnEnding', turn: 1 },
    ]);
    expect(turnModule.fromEntry(drawInDiscard, table, context(intoDiscard))).toEqual([]);
  });

  it('is the module of each of its four kinds, listed once in the registry', () => {
    for (const kind of ['turnStarted', 'turnEnding', 'segmentStarted', 'segmentEnded'] as const)
      expect(eventModuleOf(kind)).toBe(turnModule);
    expect(eventModules().filter((m) => m === turnModule)).toHaveLength(1);
  });

  it("joins the opening hand's draw before its turn events", () => {
    expect(gameEventsOf(openingHand, table).map((e) => e.kind)).toEqual(['drew', 'turnStarted', 'segmentStarted']);
  });
});

describe('the timing step, whatever the place of the turn events (#3303)', () => {
  const stepAt = (log: RecordEntry[]) => timingOf(log, table).step;

  it('is the draw for the opening hand, though it starts the first turn', () => {
    expect(stepAt([openingHand])).toBe('cards.drawn');
  });

  it('is the start of the turn for the next turn', () => {
    expect(stepAt([openingHand, intoOrders, intoDiscard, nextTurn])).toBe('turn.start');
  });

  it('is the end of the turn for the entry into discard', () => {
    expect(stepAt([openingHand, intoOrders, intoDiscard])).toBe('turn.end');
  });

  it('is the end of the turn for an entry with events of its own that begins the discard segment', () => {
    expect(gameEventsOf(failedIntoDiscard, table, intoOrders).map((e) => e.kind)).toContain('attemptFailed');
    expect(stepAt([openingHand, intoOrders, failedIntoDiscard])).toBe('turn.end');
  });
});
