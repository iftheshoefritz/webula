// The game half of the turn family (#3303, batch 9 of #3184): its reader of the log. The data half, the shapes, the
// specs and the filters, is `src/lib/triggers/events/turn.ts`. A new fact on an event changes the shape there and the
// reader here. No trigger's cost reads a group of these kinds, so the module has no `costGroup`, and no effect record
// gives one, so it has no `fromRecord`.

import type { GameEvent, GameEventOf, GameEventSegment } from '../../../../../lib/triggers/model';
import { entrySegment, type RecordEntry } from '../record/entries';
import type { GameEventModule } from './shared';

type TurnEvent = GameEventOf<'turnStarted' | 'turnEnding' | 'segmentStarted' | 'segmentEnded'>;

/**
 * The turn events of one entry, read with the entry before it, for the segment the turn left (play and draw before the
 * first entry). A `nextTurn` ends that segment, starts the turn and its play and draw, and gives nothing else; an
 * `openingHand` starts the first turn and its play and draw. Any other entry whose segment differs from the one before
 * it ends that one and starts its own; the entry into discard is the end of the turn (#1946): its "at the end of this
 * turn" actions come before `nextTurn`.
 */
export function turnEventsOf(entry: RecordEntry, previous: RecordEntry | undefined): GameEvent[] {
  const before: GameEventSegment = previous ? entrySegment(previous) : 'playAndDraw';
  if (entry.kind === 'nextTurn') {
    return [
      { kind: 'segmentEnded', segment: before },
      { kind: 'turnStarted', turn: entry.turn },
      { kind: 'segmentStarted', segment: 'playAndDraw' },
    ];
  }
  const events: GameEvent[] = [];
  if (entry.kind === 'openingHand') {
    events.push({ kind: 'turnStarted', turn: entry.turn, first: true }, { kind: 'segmentStarted', segment: 'playAndDraw' });
  }
  const after = entrySegment(entry);
  if (after !== before) events.push({ kind: 'segmentEnded', segment: before }, { kind: 'segmentStarted', segment: after });
  if (after === 'discard' && before !== 'discard') events.push({ kind: 'turnEnding', turn: entry.turn });
  return events;
}

export const turnModule: GameEventModule<TurnEvent> = {
  fromEntry: (entry, _table, { previous }) => turnEventsOf(entry, previous),
};
