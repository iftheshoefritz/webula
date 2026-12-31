// The data half of the instruction kind `changeSpend` (#3227, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/changeSpend.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a change of the spend from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * A change of the dilemma spend of the attempt in progress (#2099), `n` signed. A "may" one (#2152) is a stage of its
 * own, and with `ifCommands` it applies only while the player commands a personnel that passes the test, stopped or
 * not, never the brig: Temporal Delineation's "If you command a [Fut] or [Pa] personnel, you may also spend one extra
 * in total cost on dilemmas." The panel derives its prompt from `n` (#2660).
 */
export interface ChangeSpendInstruction {
  kind: 'changeSpend';
  n: number;
  may?: true;
  ifCommands?: DownloadTest[];
  /**
   * "and add that same number to the total cost you may spend on dilemmas" (#2152, #2333): the spend changes by `n` for
   * each dilemma the draw lost earlier in the stage, so it gains only what the draw lost.
   */
  perDrawLost?: true;
}

export const changeSpend = (n: number): ChangeSpendInstruction => ({ kind: 'changeSpend', n });
export const maySpendIfCommands = (n: number, ifCommands: DownloadTest[]): ChangeSpendInstruction => ({
  kind: 'changeSpend',
  n,
  may: true,
  ifCommands,
});

export const changeSpendSpec: InstructionSpec<ChangeSpendInstruction> = {
  follows: (step) => !step.may,
};
