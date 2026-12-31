// The game half of the instruction kind `flipPile` (#3227, #3167): its run and its record with its check and log text.
// Its data half is `src/lib/instructions/flipPile.ts`.

import type { FlipPileInstruction } from '../../../../../lib/effectSteps';
import { tableReducer } from '../../tableReducer';
import { cardsCountText } from '../../logWords';
import { isIndex } from '../record/entries';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, StageRun } from './stage';

/** The count of the dilemma pile a `flipPile` instruction turned over (#2640, Quick Trip). */
export type FlipPileRecord = { step: 'flipPile'; count: number };

function runFlipPile(step: FlipPileInstruction, _input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  // Quick Trip (#2640): the dilemma pile turned over, the bottom card on top, face down as the zone keeps it (the
  // table's shuffle in the reversed order). The bot draws from the top of the table's pile, so in a bot game its
  // next dilemma is the one that was on the bottom.
  const order = [...stage.table.dilemmaPile].reverse().map((c) => c.id);
  return {
    ...stage,
    table: tableReducer(stage.table, { type: 'shuffle', location: step.pile, order }),
    record: { step: 'flipPile', count: order.length },
  };
}

/** The game half of `flipPile`. */
export const flipPileRunner: InstructionRunner<FlipPileInstruction, FlipPileRecord> = {
  recordName: () => 'flipPile',
  // The dilemma pile flipped (#2640, Quick Trip).
  leadsWithoutInput: () => true,
  run: runFlipPile,
  // No panel: it runs with no input (`isAutomaticInstruction`, `leadsWithoutInput`).
  prompt: () => undefined,
  records: {
    flipPile: {
      isValid: (s) => isIndex(s.count),
      clauses: (s) => [`flipped the dilemma pile over (${cardsCountText(s.count)})`],
    },
  },
};
