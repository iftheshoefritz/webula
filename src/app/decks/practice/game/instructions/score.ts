// The game half of the instruction kind `score` (#3223, #3167): its run, its prompt, and its record with the record's
// check and log text. Its data half is `src/lib/instructions/score.ts`.
//
// A score that leads its stage writes the `score` record, the points it added after the clamp of the score. A score for
// each card the lead took (#2822, Cardassian Outskirts) runs after the lead and adds its points to the lead's record, the
// tail's `scored`. `scoreStepPoints` (`orders.ts`) stays with the cost steps and the attempt abilities, which read it too.

import type { ScoreInstruction } from '../../../../../lib/effectSteps';
import { scoreStepPoints } from '../../orders';
import { findInstanceAnywhere, tableReducer } from '../../tableReducer';
import { selectedCardsOf } from '../select';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/** The record of a score that leads its stage: the points it added, after the clamp of the score; below 0 for a loss (#2189). */
export interface ScoreRecord {
  step: 'score';
  points: number;
}

/** The stage's run of a score (#1812). */
function runScore(step: ScoreInstruction, _input: EffectStepInput, stage: StageRun): StageRun | null {
  // Every score leads its stage, but the score for each card the lead took (#2822, Cardassian Outskirts).
  if (!stage.lead && !step.perPick) return null;
  const { start, triggerEntry } = stage;
  // Risa Shore Leave (#2262): the points for each different species of the selector's cards, the users of the cover.
  const users = step.perSpeciesOf ? selectedCardsOf(step.perSpeciesOf, triggerEntry, start) : [];
  const species = new Set(
    users
      .map((id) =>
        String(findInstanceAnywhere(start, id)?.instance.card?.species ?? '')
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean),
  );
  // Homeward Bound (#2402): none without a mission of `ifCommandsMission`; One With the Borg (#2461): per personnel.
  // Cardassian Outskirts (#2822): for each card the stage's lead placed, so the lead's record keeps the points.
  const delta = step.perPick
    ? step.points * stage.removedCount
    : step.perSpeciesOf
      ? step.points * species.size
      : scoreStepPoints(start, step, triggerEntry);
  const next = tableReducer(stage.table, { type: 'adjustScore', delta });
  const points = next.score - stage.table.score;
  if (step.perPick && !stage.lead) return { ...stage, table: next, tail: { ...stage.tail, scored: points } };
  return { ...stage, table: next, record: { step: 'score', points } };
}

/** The prompt of a stage that a score leads: the points, and a confirm. */
const scorePrompt = (step: ScoreInstruction, { table, send }: PromptContext) => ({
  step: 'score' as const,
  points: scoreStepPoints(table, step),
  onScore: () => send({}),
});

/** The game half of `score`. */
export const scoreRunner: InstructionRunner<ScoreInstruction, ScoreRecord> = {
  recordName: () => 'score',
  leadsWithoutInput: () => true,
  run: runScore,
  prompt: scorePrompt,
  records: {
    score: {
      isValid: (s) => Number.isInteger(s.points),
      clauses: (s) => {
        const n = Math.abs(s.points);
        return [`${s.points < 0 ? 'lost' : 'scored'} ${n} ${n === 1 ? 'point' : 'points'}`];
      },
    },
  },
};
