// The data half of the instruction kind `endAttempt` (#3227, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/endAttempt.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports an end of the attempt from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { InstructionSpec } from './index';

/**
 * "end your mission attempt. That dilemma and all remaining dilemmas in the dilemma stack are returned to their owner's
 * dilemma pile." (#2982, Kes Getting Back): the face-up dilemma faced and each dilemma under it in the stack, in stack
 * order, to the bottom of the table's dilemma pile, the bot's in a bot game, so none is overcome or left beneath the
 * mission; then the attempt ends as Attempt done ends it, with no dilemma left to place. It does not fail: "If you
 * cannot meet the mission's requirements, your mission attempt has failed" (Execute Orders › Checking Mission
 * Requirements, p. 12), and an attempt that ends here never reaches that check (Glossary › attempting missions, 5.c,
 * p. 16), so no personnel is stopped for it and no "When … fail a mission attempt" row hears it. With no attempt the
 * instruction has no effect. It needs no input, so a take runs it at once.
 */
export interface EndAttemptInstruction {
  kind: 'endAttempt';
  returnStack: true;
}

export const endAttemptReturningStack = (): EndAttemptInstruction => ({ kind: 'endAttempt', returnStack: true });

export const endAttemptSpec: InstructionSpec<EndAttemptInstruction> = {
  follows: () => true,
};
