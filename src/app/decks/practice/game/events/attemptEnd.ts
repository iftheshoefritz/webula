// The game half of the end of an attempt (#3298, batch 5 of #3184): its reader of the log, the windows of step 5.b and
// of the pending fail, which no entry gives, and the personnel a random cost of the fail rolls among. The data half, the
// shapes and the specs, is `src/lib/triggers/events/attemptEnd.ts`. A new fact on an event changes the shape there and
// the reader here. No trigger's cost reads a group of these kinds, so the module has no `costGroup`, and no effect record
// gives one, so it has no `fromRecord`.
//
// The reader of a fail gives the `attemptFailed`, then the `stopped` of the personnel its stop stopped, not by a dilemma,
// so it stays whole (#3184, Decision point 3), as the end of a combat gives its `stopped`.

import { attemptEndSpecs } from '../../../../../lib/triggers/events/attemptEnd';
import type { GameEvent, GameEventOf } from '../../../../../lib/triggers/model';
import type { RecordEntry } from '../record/entries';
import { requirementSubtractOptionsOf } from '../../attempt';
import { attemptingCards, type TableState } from '../../tableReducer';
import { nameOf, namedCard, names, onTable, type GameEventModule } from './shared';

type AttemptEndEvent = GameEventOf<'checkingRequirements' | 'aboutToFail' | 'attemptFailed'>;

/**
 * Step 5.b of the attempt in progress (#2672), or null: "5. Complete mission attempt a. "(When/While) . . . attempting
 * a mission" triggers process and may be used until the end of the mission attempt. b. "(When/While) . . . checking
 * . . . mission requirements" triggers process and may be used until the end of the mission attempt. c. Active Player
 * shows all requirements needed to complete the mission." (Rulebook v4, Glossary › attempting missions, p. 16). It holds
 * while the `checkingRequirements` span does (the stack of an attempt in `'face'` is empty), the attempt is not failing,
 * its mission is not completed, and some attempting personnel is unstopped. `skills` are the skills the requirements
 * name now (`requirementSubtractOptionsOf`). "If the mission requirements change at any point during part 5, return to
 * the beginning of part 5" (5.d), so it stays open after a use. Derived, never stored, so an undo and a reload restore it.
 */
export function checkingRequirementsEventOf(table: TableState): GameEventOf<'checkingRequirements'> | null {
  const attempt = table.attempt;
  if (!attempt || attempt.phase !== 'face' || attempt.failing || table.dilemmaStack.length) return null;
  if (table.missions[attempt.missionIndex]?.completed) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  const personnel = row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) }));
  if (!personnel.length) return null;
  return {
    kind: 'checkingRequirements',
    missionIndex: attempt.missionIndex,
    ...(attempt.shipId !== undefined ? { shipId: attempt.shipId } : {}),
    personnel,
    skills: requirementSubtractOptionsOf(table),
    step: attemptEndSpecs.checkingRequirements.step,
  };
}

/**
 * The pending fail of the attempt in progress and its stop (#2196), or null: "c. Active Player shows all requirements
 * needed to complete the mission. If he or she cannot, all of the personnel involved are stopped and all "When . . .
 * fail a mission attempt" triggers … process." (Rulebook v4, Glossary › attempting missions, 5.c, p. 16). It holds
 * while the attempt is failing (`Attempt.failing`), at step `'attempt.aboutToFail'`: `involved`, the unstopped
 * personnel of the attempting row, and `cards`, those the stop would stop, less the ones a prevent took out. Derived,
 * never stored, so no `stopped` subscriber hears a stop that has not happened.
 */
export function aboutToFailEventOf(table: TableState): GameEvent | null {
  const attempt = table.attempt;
  if (!attempt?.failing) return null;
  const notStopped = new Set(attempt.failing.notStopped ?? []);
  const involved = (attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [])
    .filter((c) => c.card?.type === 'personnel' && !c.stopped)
    .map((c) => ({ id: c.id, name: nameOf(c) }));
  return {
    kind: 'aboutToFail',
    missionIndex: attempt.missionIndex,
    cards: involved.filter((c) => !notStopped.has(c.id)),
    involved,
    step: attemptEndSpecs.aboutToFail.step,
  };
}

/**
 * A failed attempt (#2195), after the dilemmas Attempt done put beneath the mission: one `attemptFailed`, then a
 * `stopped` of the personnel the fail stopped, not by a dilemma. "If he or she cannot, all of the personnel involved are
 * stopped and all "When . . . fail a mission attempt" triggers and "When . . . mission attempt fails" triggers process."
 * (Rulebook v4, Glossary › attempting missions, 5.c, p. 16). The fail is the event the 5.c rows wait for, and the stop
 * is the action that is part of it, so the fail comes first and a "When … stopped" row hears the stop after it. An
 * attempt with no one left fails with none involved and stops no one.
 */
export function failedEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'attemptEnded' }>): GameEvent[] {
  if (entry.failed !== true) return [];
  const missionIndex = table.missions.findIndex((s) => s.mission && nameOf(s.mission) === entry.mission);
  if (missionIndex < 0) return [];
  const ids = names(entry.involvedIds);
  const involved = names(entry.involved).map((name, i) => (ids[i] ? { id: ids[i], name } : { name }));
  // The stopped are among the involved: each takes the id of the first involved card of its name not yet taken.
  const left = [...involved];
  const stopped = names(entry.stopped).map((name) => {
    const at = left.findIndex((c) => c.name === name);
    return at < 0 ? namedCard(table, name, onTable) : left.splice(at, 1)[0];
  });
  return [
    {
      kind: 'attemptFailed',
      missionIndex,
      involved,
      ...(typeof entry.began === 'number' ? { began: entry.began } : {}),
      ...(Array.isArray(entry.stoppedDuring) ? { stoppedDuring: names(entry.stoppedDuring) } : {}),
    },
    ...(stopped.length ? [{ kind: 'stopped' as const, cards: stopped, byDilemma: false }] : []),
  ];
}

/**
 * The personnel a cost step `place` of `randomInvolved` may roll (#2196, Archer IV): the involved of an `aboutToFail` event
 * still in the attempting row. None for any other event.
 */
export function randomInvolvedOf(table: TableState, event: GameEvent): string[] {
  const attempt = table.attempt;
  if (event.kind !== 'aboutToFail' || !attempt) return [];
  const row = new Set((attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? []).map((c) => c.id));
  return event.involved.flatMap((c) => (c.id && row.has(c.id) ? [c.id] : []));
}

export const attemptEndModule: GameEventModule<AttemptEndEvent> = {
  fromEntry: (entry, table) => (entry.kind === 'attemptEnded' ? failedEvents(table, entry) : []),
};
