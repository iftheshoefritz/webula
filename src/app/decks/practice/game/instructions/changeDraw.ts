// The game half of the instruction kind `changeDraw` (#3227, #3167): its run and its prompt. Its data half is
// `src/lib/instructions/changeDraw.ts`. Its record, `attemptChange`, is shared with `changeSpend` (`./attemptChange`).
//
// A change of the attempt's draw (#2099) writes the tail's `drawChange`; a lead writes the record `attemptChange` too.

import { drawToSpendCount, type ChangeDrawInstruction } from '../../../../../lib/effectSteps';
import type { EffectStepInput } from '../state';
import { attemptChangeRecords, type AttemptChangeRecord } from './attemptChange';
import type { InstructionRunner, StageRun } from './stage';

function runChangeDraw(step: ChangeDrawInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  const attempt = stage.table.attempt;
  if (step.upTo) {
    // I Don't Like to Lose (#2152, #2333): k from 0 to -`n`, capped at the draw, off the draw; the `perDrawLost`
    // change of the spend after it adds the same k.
    if (!stage.lead || typeof input.count !== 'number' || !Number.isFinite(input.count)) return null;
    const k = attempt ? drawToSpendCount(-step.n, input.count, attempt.draw) : 0;
    const changed =
      attempt && k > 0
        ? {
            table: { ...stage.table, attempt: { ...attempt, draw: attempt.draw - k } },
            tail: { ...stage.tail, drawChange: (stage.tail.drawChange ?? 0) - k },
          }
        : {};
    return { ...stage, ...changed, record: { step: 'attemptChange' } };
  }
  // "plus or minus any modifiers, minimum 0" (Glossary › attempting missions, 2.b, p. 16). With no attempt in
  // progress the instruction has no effect.
  const changed = attempt
    ? {
        table: { ...stage.table, attempt: { ...attempt, draw: Math.max(0, attempt.draw + step.n) } },
        tail: { ...stage.tail, drawChange: (stage.tail.drawChange ?? 0) + step.n },
      }
    : {};
  return { ...stage, ...changed, ...(stage.lead ? { record: { step: 'attemptChange' as const } } : {}) };
}

/** The game half of `changeDraw`. */
export const changeDrawRunner: InstructionRunner<ChangeDrawInstruction, AttemptChangeRecord> = {
  recordName: () => 'attemptChange',
  // A change of the attempt's draw (#2099); an `upTo` one waits for the player's pick.
  leadsWithoutInput: (step) => !step.upTo,
  run: runChangeDraw,
  prompt: (step, { table, send }) => {
    // I Don't Like to Lose (#2152, #2333): k off the attempt's draw, and the stage's spend change adds as many.
    if (!step.upTo) return undefined;
    return { step: 'drawToSpend', max: -step.n, draw: table.attempt?.draw ?? 0, onApply: (count) => send({ count }) };
  },
  records: attemptChangeRecords,
};
