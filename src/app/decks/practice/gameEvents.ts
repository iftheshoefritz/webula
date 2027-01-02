// The game events of a log entry (#1903, part 1 of #1867): what one entry of the effective log did, in the
// vocabulary of the trigger rows (`GameEvent` in `src/lib/triggers/model.ts`). The events derive from the entry
// alone, and the table it left supplies the card instances, so an undo, a redo and a reload agree, as with
// `pendingPlayEffectOf`. Most entries name cards by display name; the table finds the instance again where it
// still holds it, and an event keeps the name alone where it does not.
//
// `entryEvents` asks the registry of the game halves of the event kinds (`game/events/`, #3257) and names no kind: a
// kind moved into a module reads its events there, and the rest are behind the registry's temporary entry `unmoved`.
// The readers of one entry are in the game halves, which `savedTargetMigration.ts` imports too (#3260): its frozen copy
// of `entryEvents` calls them in the order of version 6, to convert an old save's addresses. This file keeps the window
// `aboutToEventOf` until batch 6b of #3184 moves it.

import { dilemmaRequiresSkill } from '../../../lib/dilemmaBot/pile/requiresSkill';
import { STEP_OF_EVENT, type GameEvent } from '../../../lib/triggers/model';
import type { PlayEffectRecord, RecordEntry } from './game/record/entries';
import { pendingDilemmaActionOf, revealedPileAttemptOf } from './attempt';
import { findInstanceAnywhere, type TableState } from './tableReducer';
import { eventModules, type EntryEventsContext } from './game/events';
import { nameOf, withAttemptInProgress } from './game/events/shared';

/**
 * The pending action of the revealed dilemma as an "about to" event (#2076), or null: the next action of its list after
 * the progress (`pendingDilemmaActionOf`), with its op, its personnel and its index, at step `'dilemma.action'`. It is
 * derived, never stored, and no log entry gives it, so no `stopped` or `killed` subscriber hears an action that has not
 * happened. Null once a prevent was used on that action: "If a card, action, or effect is prevented, no further
 * response actions to that card, action, or effect may be taken" (Rulebook v4, Glossary › actions › Response actions,
 * p. 15). `prevented`: the card that prevents the whole dilemma (`revealedPreventionOf`), which leaves it no pending action.
 */
export function aboutToEventOf(table: TableState, prevented: string | null = null): GameEvent | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || !top) return null;
  const pending = pendingDilemmaActionOf(table, prevented);
  // A captive freed into the attempt (#3189), or an exchange (#3310), is no action a personnel is about to suffer.
  if (
    !pending?.action.op ||
    pending.action.op === 'join' ||
    pending.action.op === 'aboard' ||
    pending.action.op === 'joinFromShip' ||
    attempt.revealSnapshot?.preventedActions?.some((p) => p.index === pending.index)
  )
    return null;
  let requires: boolean | undefined;
  return {
    kind: 'aboutTo',
    op: pending.action.op,
    cards: pending.action.ids.map((id) => {
      const instance = findInstanceAnywhere(table, id)?.instance;
      return { id, name: instance ? nameOf(instance) : '' };
    }),
    byDilemma: true,
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    action: pending.index,
    dilemmaCost: Number(top.card?.cost) || 0,
    // Read once and only when a row asks (#2864), as `revealedDilemmasOf` reads it: a dilemma that cannot be read
    // against the attempt requires a skill.
    get dilemmaRequiresSkill() {
      if (requires === undefined) {
        const read = revealedPileAttemptOf(table);
        requires = !read || dilemmaRequiresSkill(top.card, read);
      }
      return requires;
    },
    step: STEP_OF_EVENT.aboutTo,
  };
}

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

// The events of the entry (#3257): each module of the registry's (`game/events/index.ts`), in its order, joined. A
// module reads the records of an effect the entry holds through `recordEvents`, every module's `fromRecord` joined.
function entryEvents(entry: RecordEntry, table: TableState, previous?: RecordEntry): GameEvent[] {
  const context: EntryEventsContext = { previous, recordEvents: (effect, played) => effectRecordEventsOf(table, effect, played) };
  return eventModules().flatMap((m) => m.fromEntry(entry, table, context));
}

/** The events of an effect's records: each module's `fromRecord`, in the registry's order, joined. */
const effectRecordEventsOf = (table: TableState, effect: PlayEffectRecord | null | undefined, played?: ReadonlySet<string>): GameEvent[] =>
  eventModules().flatMap((m) => m.fromRecord?.(table, effect, played) ?? []);
