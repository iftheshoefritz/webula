// The set primitive of the shared interpreter: a status set on cards by id. The primitive is internal to the
// interpreter: no card row names it, and no instruction kind is one. It goes through the table's `setStopped`. The verbs
// stop and unstop (#2315, #2347) set it from their game halves, `instructions/stop.ts` and `instructions/unstop.ts`.
//
// The verb gain of an attempt ability (#2331, Play and Draw Cards › Skills, p. 9) sets a characteristic until an end
// on the same primitive, `setUntil`: a `TimedChange` on the attempt, which the attribute and skill readers add and
// `endAttempt`, or the end of its dilemma, ends. A `modify` instruction's change goes the same way, and so do the verbs
// lose and forbid (`instructions/lose.ts`, `instructions/forbid.ts`).

import type { TimedChange } from '../../../../lib/modifiers/model';
import { tableReducer, type TableState } from '../tableReducer';

/** A status the set primitive sets. Stopped is the one a verb sets today. */
export type CardStatus = { stopped: boolean };

/** Sets `status` on the cards `ids` (the set primitive); none changes nothing. */
export const setStatus = (table: TableState, ids: readonly string[], status: CardStatus): TableState =>
  ids.length ? tableReducer(table, { type: 'setStopped', ids: [...ids], stopped: status.stopped }) : table;

/**
 * Sets `change` on the attempt until its end (the set primitive of a characteristic); no attempt changes nothing. With
 * `untilTurnEnd` (#2398) it is set on the table's `turnTimed` instead, "until the end of the turn", which outlasts the
 * attempt.
 */
export const setUntil = (table: TableState, change: TimedChange, untilTurnEnd = false): TableState =>
  untilTurnEnd
    ? { ...table, turnTimed: [...(table.turnTimed ?? []), change] }
    : table.attempt
      ? { ...table, attempt: { ...table.attempt, timed: [...(table.attempt.timed ?? []), change] } }
      : table;
