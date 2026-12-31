// The data half of the instruction kind `changeDraw` (#3227, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/changeDraw.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a change of the draw from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { InstructionSpec } from './index';

/** A change of the dilemma draw of the attempt in progress (#2099), `n` signed. */
export interface ChangeDrawInstruction {
  kind: 'changeDraw';
  n: number;
  /**
   * "subtract up to three dilemmas from the number of dilemmas you may draw" (#2152, #2333): the player picks k from 0
   * to -`n`, capped at the attempt's draw (`drawToSpendCount`), and the draw loses k. A stage lead, not automatic.
   */
  upTo?: true;
}

export const changeDraw = (n: number): ChangeDrawInstruction => ({ kind: 'changeDraw', n });

export const changeDrawSpec: InstructionSpec<ChangeDrawInstruction> = {
  follows: (step) => !step.upTo,
};
