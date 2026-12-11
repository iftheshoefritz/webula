// The verb stop of the shared interpreter (#2315, Glossary › stopped, p. 19), on its set primitive: a status set on
// cards by id. The primitive is internal to the interpreter: no card row names it, and no step kind is one. It goes
// through the table's `setStopped`.
//
// The verb gain of an attempt ability (#2331, Play and Draw Cards › Skills, p. 9) sets a characteristic until an end
// on the same primitive, `setUntil`: a `TimedChange` on the attempt, which the attribute and skill readers add and
// `endAttempt`, or the end of its dilemma, ends. A `modify` step's change goes the same way.
//
// The record keeps the shape the one-card kind wrote before the verb, so a saved game's log, its events and its replays
// read the same: `stopUsers` for the users of the cover (#2263, Hostile Takeover), with the cards it stopped by name.
// `stoppedEventsOf` (`gameEvents.ts`) reads it back as one `stopped` event, not by a dilemma.

import type { CardSelector, StopStep } from '../../../../lib/effectSteps';
import type { TimedChange } from '../../../../lib/modifiers/model';
import { findInstanceAnywhere, tableReducer, type TableState } from '../tableReducer';
import type { EffectRecordStepName, EffectStepRecord, RecordEntry } from './record/entries';
import { cardName } from './record/entryFor';
import { selectedCardsOf } from './select';

/** A status the set primitive sets. Stopped is the one a verb sets today. */
export type CardStatus = { stopped: boolean };

/** Sets `status` on the cards `ids` (the set primitive); none changes nothing. */
export const setStatus = (table: TableState, ids: readonly string[], status: CardStatus): TableState =>
  ids.length ? tableReducer(table, { type: 'setStopped', ids: [...ids], stopped: status.stopped }) : table;

/** Sets `change` on the attempt until its end (the set primitive of a characteristic); no attempt changes nothing. */
export const setUntil = (table: TableState, change: TimedChange): TableState =>
  table.attempt ? { ...table, attempt: { ...table.attempt, timed: [...(table.attempt.timed ?? []), change] } } : table;

/** The name of a stop's record, by its selector: the record name of the one-card kind it replaced. */
export const stopRecordName = (of: CardSelector): Extract<EffectRecordStepName, 'stopUsers'> => {
  switch (of.kind) {
    case 'coverUsers':
      return 'stopUsers';
  }
};

/**
 * Stops the personnel of the step's selector that are still on the table and unstopped; one already stopped, or gone,
 * is not stopped again. None to stop stops no one, and the record says so.
 */
export function runStop(table: TableState, used: RecordEntry | undefined, step: StopStep): { table: TableState; record: EffectStepRecord } {
  const ids = selectedCardsOf(step.of, used).filter((id) => {
    const found = findInstanceAnywhere(table, id)?.instance;
    return !!found && found.card?.type === 'personnel' && !found.stopped;
  });
  return { table: setStatus(table, ids, { stopped: true }), record: { step: stopRecordName(step.of), cards: ids.map((id) => cardName(table, id)) } };
}
