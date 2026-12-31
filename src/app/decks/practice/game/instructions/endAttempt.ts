// The game half of the instruction kind `endAttempt` (#3227, #3167): its run and its record with its check and log text.
// Its data half is `src/lib/instructions/endAttempt.ts`.

import type { EndAttemptInstruction } from '../../../../../lib/effectSteps';
import { tableReducer } from '../../tableReducer';
import { cardsText } from '../../logWords';
import { moveCards } from '../move';
import { isNames } from '../record/entries';
import { cardName, missionName } from '../record/entryFor';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, StageRun } from './stage';

/**
 * The attempt an `endAttempt` instruction ended (#2982, Kes Getting Back): its mission, and the dilemmas of the stack it
 * returned to the bottom of the dilemma pile, the faced one first; no mission when there was no attempt.
 */
export type EndAttemptRecord = { step: 'endAttempt'; mission?: string; returned: string[] };

function runEndAttempt(_step: EndAttemptInstruction, _input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  // Kes Getting Back (#2982): the faced dilemma and the rest of the stack, in stack order, to the bottom of the
  // dilemma pile, then the attempt's end as Attempt done makes it, not failed. Its end clears the reveal snapshot
  // and `Attempt.timed` with the attempt.
  const attempt = stage.table.attempt;
  if (!attempt) return { ...stage, record: { step: 'endAttempt', returned: [] } };
  const ids = stage.table.dilemmaStack.map((c) => c.id);
  const returned = ids.map((id) => cardName(stage.table, id));
  const mission = missionName(stage.table, attempt.missionIndex);
  const moved = ids.length ? moveCards(stage.table, ids, { to: 'dilemmaPile', position: 'bottom' }) : stage.table;
  if (!moved) return null;
  return {
    ...stage,
    table: tableReducer(moved, { type: 'endAttempt', notFailed: true }),
    record: { step: 'endAttempt', mission, returned },
  };
}

/** The game half of `endAttempt`. */
export const endAttemptRunner: InstructionRunner<EndAttemptInstruction, EndAttemptRecord> = {
  recordName: () => 'endAttempt',
  // The end of the attempt, its stack back to the dilemma pile (#2982).
  leadsWithoutInput: () => true,
  run: runEndAttempt,
  // No panel: it runs with no input (`isAutomaticInstruction`, `leadsWithoutInput`).
  prompt: () => undefined,
  records: {
    endAttempt: {
      isValid: (s) => isNames(s.returned) && (s.mission === undefined || typeof s.mission === 'string'),
      // Kes Getting Back (#2982): the attempt ended, its stack back in the dilemma pile.
      clauses: (s) =>
        s.mission
          ? [
              `ended the mission attempt at ${s.mission}${s.returned.length ? `, returning ${cardsText(s.returned)} to the dilemma pile` : ''}`,
            ]
          : ['ended no mission attempt'],
    },
  },
};
