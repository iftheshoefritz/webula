// The abilities of the mission registry (#2002): one `MissionAbility` row of `missionModels`, wrapped with its clause
// and its tags, so a templated mission stays one short line. A leaf, as `model.ts` is (it says why): it imports the
// effect steps and the row types, never the registry.
//
// The row's `text` is the clause with the braces of the card data dropped, as `missionModels.test` expects. The
// `requirements`, `standingCost`, `noComplete` and `attributes` rows are continuous effects; every other trigger is an action, and
// a `when` action is mandatory unless its clause says "may".

import { score } from '../effectSteps';
import type { CompletionCondition, MissionAbility } from '../missionModels';
import { clauseUseLimit } from '../useLimit';
import type { AbilityInput, Opener, ResponseKind } from './model';
import { ALWAYS } from './modifierAbilities';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A mission row before its text: the text comes from the clause. */
export type MissionRowInput = DistributiveOmit<MissionAbility, 'text'>;

const CONTINUOUS: readonly MissionAbility['trigger'][] = ['requirements', 'standingCost', 'attributes', 'noComplete'];

/** "When you complete this mission": the completion, attempting missions 5.d. */
export const COMPLETED: Opener = { when: 'mission.completed' };
/** "When you begin a mission attempt here": attempting missions 1.b. */
export const ATTEMPT_BEGINS: Opener = { when: 'attempt.begins' };
/** "When you check if this mission's requirements can be met": attempting missions 5.b. */
export const CHECKING_REQUIREMENTS: Opener = { when: 'attempt.checkingRequirements' };
/** "When a player is about to draw dilemmas": attempting missions 2.a. */
export const ABOUT_TO_DRAW_DILEMMAS: Opener = { when: 'attempt.aboutToDrawDilemmas' };
/** "When … is revealed here": attempting missions 3.d. */
export const REVEALED: Opener = { when: 'dilemma.revealed' };
/** "When you play …, … is cost -1": playing a card, step 3. */
export const COST_RELATED: Opener = { when: 'play.costRelated' };
/** "While this mission is complete, …": a standing cost whose cost row reads its condition itself. */
export const WHILE_COST: Opener = { while: 'inCost' };

const noBraces = (clause: string): string => clause.replace(/[{}]/g, '');

/** The mission ability `row` of the mission labelled `label`, of the clause `clause`, opened by `opens`. */
export function missionAbility(label: string, clause: string, opens: Opener, row: MissionRowInput, response?: ResponseKind): AbilityInput {
  // "… cannot be prevented" (#2862) is a continuous effect too, which no event opens.
  const continuous = CONTINUOUS.includes(row.trigger) || (row.trigger === 'onDilemmaReveal' && row.reveal.kind === 'noPrevent');
  const limit = clauseUseLimit(clause);
  const respond = !continuous && 'when' in opens;
  return {
    clause,
    is: continuous ? 'continuous' : 'action',
    opens,
    ...(respond ? { mandatory: !/\bmay\b/i.test(clause), ...(response ? { response } : {}) } : {}),
    ...(limit ? { limit } : {}),
    model: { concern: 'mission', label, row: { ...row, text: noBraces(clause) } as MissionAbility },
  };
}

/** A standing cost of the mission registry: its cost model is the card's cost ability beside it (`costRule`, #2001). */
export const standingCost = (label: string, clause: string, opens: Opener): AbilityInput =>
  missionAbility(label, clause, opens, { trigger: 'standingCost' });

/** "When you play a <keyword> event, if this mission is complete, that event is cost -1." */
export const keywordEvent = (label: string, clause: string): AbilityInput => standingCost(label, clause, COST_RELATED);

/** A completion that scores `points` when `condition` holds (#1908); `notChecked` the opponents' part of it. */
export const scoreOnComplete = (
  label: string,
  clause: string,
  condition: CompletionCondition,
  points: number,
  notChecked?: string,
): AbilityInput =>
  missionAbility(label, clause, COMPLETED, {
    trigger: 'onComplete',
    completion: { kind: 'score', condition, steps: [score(points)], ...(notChecked ? { notChecked } : {}) },
  });

/** The attribute change of a mission: its modifier row is beside it, in the same definition. */
export const missionAttributes = (label: string, clause: string): AbilityInput =>
  missionAbility(label, clause, ALWAYS, { trigger: 'attributes' });

/** "You cannot complete this mission if …" (#2825): the completion is forbidden while `forbid` holds. */
export const noComplete = (label: string, clause: string, forbid: CompletionCondition): AbilityInput =>
  missionAbility(label, clause, ALWAYS, { trigger: 'noComplete', forbid });
