// The game half of the instruction kind `beginSegment` (#3227, #3167): its run and its record with its check and log text.
// Its data half is `src/lib/instructions/beginSegment.ts`.

import type { BeginSegmentInstruction } from '../../../../../lib/effectSteps';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, StageRun } from './stage';

/** The segment a `beginSegment` instruction began (#2640, Quick Trip), and the hand limit it set for the rest of the turn. */
export type BeginSegmentRecord = { step: 'beginSegment'; segment: 'discard'; handLimit?: 'any' };

function runBeginSegment(step: BeginSegmentInstruction, _input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  // Quick Trip (#2640): the turn moves to the segment, as the next-segment button moves it, and "(you may keep any
  // number of cards in hand)" lifts the hand limit until the end of the turn, so the segment asks for no discard.
  return {
    ...stage,
    table: { ...stage.table, segment: step.segment, ...(step.handLimit ? { handLimit: step.handLimit } : {}) },
    record: { step: 'beginSegment', segment: step.segment, ...(step.handLimit ? { handLimit: step.handLimit } : {}) },
  };
}

/** The game half of `beginSegment`. */
export const beginSegmentRunner: InstructionRunner<BeginSegmentInstruction, BeginSegmentRecord> = {
  recordName: () => 'beginSegment',
  // The turn moved to a segment (#2640, Quick Trip).
  leadsWithoutInput: () => true,
  run: runBeginSegment,
  // No panel: it runs with no input (`isAutomaticInstruction`, `leadsWithoutInput`).
  prompt: () => undefined,
  records: {
    beginSegment: {
      isValid: (s) => s.segment === 'discard' && (s.handLimit === undefined || s.handLimit === 'any'),
      clauses: (s) => [`began the Discard Excess Cards segment${s.handLimit === 'any' ? ', keeping any number of cards in hand' : ''}`],
    },
  },
};
