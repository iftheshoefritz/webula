// The game half of the instruction kind `preventEngagement` (#3226, #3167): its run, its prompt, and its record with its
// check and log text. Its data half is `src/lib/instructions/preventEngagement.ts`.
//
// Malcolm Reed, Rachel Garrett (#3069): the engagement in progress of another effect ends with no result. It changes the
// records of that effect (`withEngagementRecords`, `game/combat.ts`), so its own record names only the mission.

import type { PreventEngagementInstruction } from '../../../../../lib/effectSteps';
import type { TableState } from '../../tableReducer';
import { beginTotalOf, joinableEngagementOf, withEngagementRecords } from '../combat';
import { isIndex, type EffectStepRecord } from '../record/entries';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, StageRun } from './stage';

/** The record of a prevent that leads its stage (#3069): the engagement in progress prevented, its mission by slot and by name. */
export type PreventEngagementRecord = { step: 'preventEngagement'; missionIndex: number; mission: string };

/**
 * Prevents the engagement in progress (#3069, `PreventEngagementInstruction`), by the card named `by`: its result is recorded as
 * `prevented` with no totals compared, so the effect that began it goes on to its end, which stops each involved ship and
 * personnel, with no win. No personnel returns to the hand, as with a prevent of the opponent's (#2736). Null with no
 * engagement in progress, or one that has its result.
 */
export function runPreventEngagement(table: TableState, by: string): { table: TableState; record: PreventEngagementRecord } | null {
  const engagement = joinableEngagementOf(table);
  if (!engagement) return null;
  const { begin } = engagement;
  const result: EffectStepRecord = {
    step: 'combatResult',
    engagement: true,
    missionIndex: begin.missionIndex,
    total: beginTotalOf(table, begin),
    opponent: 0,
    result: 'prevented',
    by,
    involved: begin.involved,
    cards: begin.cards,
    ...(begin.ships ? { ships: begin.ships } : {}),
  };
  const changed = withEngagementRecords(table, engagement, (steps) => [...steps, result]);
  return changed && { table: changed, record: { step: 'preventEngagement', missionIndex: begin.missionIndex, mission: begin.mission } };
}

/** Runs a prevent that leads a trigger's stage, by the trigger's card; null for another subject. */
function runPreventEngagementStage(_step: PreventEngagementInstruction, _input: EffectStepInput, stage: StageRun): StageRun | null {
  if (!stage.lead || stage.subject.kind !== 'trigger') return null;
  const ran = runPreventEngagement(stage.table, stage.subject.pending.name);
  if (!ran) return null;
  return { ...stage, table: ran.table, record: ran.record };
}

/** The game half of `preventEngagement`. */
export const preventEngagementRunner: InstructionRunner<PreventEngagementInstruction, PreventEngagementRecord> = {
  recordName: () => 'preventEngagement',
  // The engagement in progress prevented (#3069): no input.
  leadsWithoutInput: () => true,
  run: runPreventEngagementStage,
  // No panel: it runs with no input.
  prompt: () => undefined,
  records: {
    preventEngagement: {
      isValid: (s) => isIndex(s.missionIndex) && typeof s.mission === 'string',
      // The engagement in progress prevented by the player's own card (#3069).
      clauses: (s) => [`prevented the engagement at ${s.mission}`],
    },
  },
};
