// The game half of the instruction kind `changeSpend` (#3227, #3167): its run and its prompt. Its data half is
// `src/lib/instructions/changeSpend.ts`. Its record, `attemptChange`, is shared with `changeDraw` (`./attemptChange`).
//
// A change of the attempt's spend (#2099) writes the tail's `spendChange`; a lead writes the record `attemptChange` too.
// A `perDrawLost` one reads the tail's `drawChange`, which the `upTo` change of the draw before it wrote.

import type { ChangeSpendInstruction } from '../../../../../lib/effectSteps';
import type { EffectStepInput } from '../state';
import { attemptChangeRecords, commandsPersonnel, type AttemptChangeRecord } from './attemptChange';
import type { InstructionRunner, StageRun } from './stage';

function runChangeSpend(step: ChangeSpendInstruction, _input: EffectStepInput, stage: StageRun): StageRun | null {
  const attempt = stage.table.attempt;
  const record = stage.lead ? { record: { step: 'attemptChange' as const } } : {};
  if (step.perDrawLost) {
    const lost = -(stage.tail.drawChange ?? 0);
    const changed =
      attempt && lost > 0
        ? {
            table: { ...stage.table, attempt: { ...attempt, spend: Math.max(0, attempt.spend + step.n * lost) } },
            tail: { ...stage.tail, spendChange: (stage.tail.spendChange ?? 0) + step.n * lost },
          }
        : {};
    return { ...stage, ...changed, ...record };
  }
  // Temporal Delineation (#2152): "If you command a [Fut] or [Pa] personnel, you may also spend one extra": with no
  // such personnel the stage is refused, and the player ends it.
  if (step.ifCommands && !commandsPersonnel(stage.table, step.ifCommands)) return null;
  // "plus or minus any modifiers, minimum 0" (Glossary › attempting missions, 2.b, p. 16). With no attempt in
  // progress the instruction has no effect.
  const changed = attempt
    ? {
        table: { ...stage.table, attempt: { ...attempt, spend: Math.max(0, attempt.spend + step.n) } },
        tail: { ...stage.tail, spendChange: (stage.tail.spendChange ?? 0) + step.n },
      }
    : {};
  return { ...stage, ...changed, ...record };
}

/** The game half of `changeSpend`. */
export const changeSpendRunner: InstructionRunner<ChangeSpendInstruction, AttemptChangeRecord> = {
  recordName: () => 'attemptChange',
  // A change of the attempt's spend (#2099); a "may" one waits for the player.
  leadsWithoutInput: (step) => !step.may,
  run: runChangeSpend,
  prompt: (step, { table, send }) => {
    // Temporal Delineation (#2152): a "may" spend of its own stage, with the condition it names.
    if (!step.may) return undefined;
    return {
      // The prompt from the instruction (#2660), not the card's clause; `blocked` says when its condition fails.
      step: 'attemptChange',
      text: `Spend ${step.n} more on dilemmas`,
      action: `Spend +${step.n}`,
      ...(step.ifCommands && !commandsPersonnel(table, step.ifCommands) ? { blocked: 'You command no such personnel.' } : {}),
      onApply: () => send({}),
    };
  },
  records: attemptChangeRecords,
};
