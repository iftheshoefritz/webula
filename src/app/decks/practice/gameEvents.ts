// The game events of a log entry (#1903, part 1 of #1867): what one entry of the effective log did, in the
// vocabulary of the trigger rows (`GameEvent` in `src/lib/triggers/model.ts`). The events derive from the entry
// alone, and the table it left supplies the card instances, so an undo, a redo and a reload agree, as with
// `pendingPlayEffectOf`. Most entries name cards by display name; the table finds the instance again where it
// still holds it, and an event keeps the name alone where it does not.
//
// `entryEvents` asks the registry of the game halves of the event kinds (`game/events/`, #3257) and names no kind and no
// entry kind: each kind reads its events in its module. The readers of one entry are in the game halves, which
// `savedTargetMigration.ts` imports too (#3260): its frozen copy of `entryEvents` calls them in the order of version 6,
// to convert an old save's addresses.

import { STEP_OF_EVENT, type GameEvent } from '../../../lib/triggers/model';
import { effectRecordsOf, type PlayEffectRecord, type RecordEntry } from './game/record/entries';
import type { TableState } from './tableReducer';
import { eventModules, type EntryEventsContext } from './game/events';
import { withAttemptInProgress } from './game/events/shared';

/**
 * The game events of `entry`, an entry of the effective log, read with `table`, the table it left (or one later,
 * whose instances it still finds), and `previous`, the entry before it, for the segment the turn left. A `move`
 * gives a `played` for each card it charged, and a ship's move by the order its event (each in its module,
 * `game/events/`); a Draw 7 starts the first turn. A change of segment, by the next-turn
 * button or by an attempt started in play and draw, ends the segment before it and starts the new one; the next
 * turn ends the last segment, starts the turn and its play and draw; the start of the discard segment ends the
 * turn (`turnEnding`). An entry from before a field existed gives the events it can: a move with no `plays` its
 * plays with no traits, an entry with no `segment` play and draw. Each event has its `step` (`STEP_OF_EVENT`, #2005).
 */
export function gameEventsOf(entry: RecordEntry, table: TableState, previous?: RecordEntry): GameEvent[] {
  // Each event carries the step of the timing sequences it is (#2005).
  return withAttemptInProgress(table, entryEvents(entry, table, previous)).map((e) => ({ ...e, step: STEP_OF_EVENT[e.kind] }));
}

// The events of the entry (#3257), in three parts, each the modules of the registry (`game/events/index.ts`) in its
// order: what came before the effect (`beforeRecords`, a cost's or an instead's), then the events of each effect record
// the entry holds (`effectRecordsOf`), one record after the other, then the events of the entry itself (`fromEntry`).
function entryEvents(entry: RecordEntry, table: TableState, previous?: RecordEntry): GameEvent[] {
  const modules = eventModules();
  const context: EntryEventsContext = { previous, recordEvents: (effect, played) => effectRecordEventsOf(table, effect, played) };
  return [
    ...modules.flatMap((m) => m.beforeRecords?.(entry, table) ?? []),
    ...effectRecordsOf(entry).flatMap(({ effect, played }) => effectRecordEventsOf(table, effect, played)),
    ...modules.flatMap((m) => m.fromEntry(entry, table, context)),
  ];
}

/** The events of an effect's records: each module's `fromRecord`, in the registry's order, joined. */
const effectRecordEventsOf = (table: TableState, effect: PlayEffectRecord | null | undefined, played?: ReadonlySet<string>): GameEvent[] =>
  eventModules().flatMap((m) => m.fromRecord?.(table, effect, played) ?? []);
