// The set primitive of the shared interpreter: a status set on cards by id. The primitive is internal to the
// interpreter: no card row names it, and no instruction kind is one. It goes through the table's `setStopped`. The verbs
// stop and unstop (#2315, #2347) set it from their game halves, `instructions/stop.ts` and `instructions/unstop.ts`.
//
// The verb gain of an attempt ability (#2331, Play and Draw Cards › Skills, p. 9) sets a characteristic until an end
// on the same primitive, `setUntil`: a `TimedChange` on the attempt, which the attribute and skill readers add and
// `endAttempt`, or the end of its dilemma, ends. A `modify` instruction's change goes the same way, and so do the verbs
// lose and forbid (`instructions/lose.ts`, `instructions/forbid.ts`).

import type { ModifyEffectInstruction } from '../../../../lib/effectSteps';
import type { TimedChange } from '../../../../lib/modifiers/model';
import { tableReducer, type TableState } from '../tableReducer';
import type { EffectStepRecord } from './record/entries';
import { cardName } from './record/entryFor';
import { tableViewOf } from '../tableView';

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

/**
 * The verb modify on a requirement (#2954, `ModifyEffectInstruction.requirementAttributes`): each attribute requirement of the
 * attempted mission changed by `by` for each of the player's completed missions of the type `perCompletedMission`, a
 * `TimedChange` with a `reduceAttributes` `requirement` keyed to the mission card on the attempt (`setUntil`), which
 * ends with the attempt and which `requirementAttributesReductionOf` reads where the attempted mission's row is built. A
 * change of 0 adds none. Null with no attempt, which changes nothing.
 */
export function runRequirementAttributesChange(
  table: TableState,
  source: { id: string; title: string },
  change: NonNullable<ModifyEffectInstruction['requirementAttributes']>,
): { table: TableState; record: EffectStepRecord } | null {
  const slot = table.attempt ? table.missions[table.attempt.missionIndex] : undefined;
  const mission = slot?.mission;
  if (!mission) return null;
  const count = tableViewOf(table).missions.filter((m) => m.completed && m.type === change.perCompletedMission).length;
  const amount = change.by * count;
  if (!amount) return { table, record: { step: 'modify', cards: [], changes: {} } };
  const timed: TimedChange = {
    title: source.title,
    sourceId: source.id,
    targetId: mission.id,
    changes: {},
    requirement: { reduceAttributes: amount },
  };
  return {
    table: setUntil(table, timed),
    record: { step: 'modify', cards: [cardName(table, mission.id)], changes: {}, requirementAttributes: amount },
  };
}
