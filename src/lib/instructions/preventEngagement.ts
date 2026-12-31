// The data half of the instruction kind `preventEngagement` (#3226, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/preventEngagement.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a preventEngagement from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { InstructionSpec } from './index';

/**
 * "prevent that engagement and stop each personnel and ship involved" (#3069, Malcolm Reed Damaged Security Officer,
 * Rachel Garrett Restoring the Past): the engagement in progress of another effect, before its result, gets the result
 * `prevented`, so no totals are compared, no one wins and neither `ifWin` nor `otherwise` runs, and its end stops each
 * involved ship and personnel. "Any costs of the prevented action remain paid." (Glossary › actions › Response actions,
 * p. 15) It needs no input (its game half, `game/instructions/preventEngagement.ts`).
 */
export interface PreventEngagementInstruction {
  kind: 'preventEngagement';
}

/** "prevent that engagement and stop each personnel and ship involved" (#3069). */
export const preventEngagement = (): PreventEngagementInstruction => ({ kind: 'preventEngagement' });

export const preventEngagementSpec: InstructionSpec<PreventEngagementInstruction> = {
  // A prevent leads its stage, which a trigger runs with no panel (`leadsWithoutInput`).
  follows: () => false,
};
