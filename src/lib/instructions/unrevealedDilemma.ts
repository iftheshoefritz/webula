// The data half of the instruction kind `unrevealedDilemma` (#3227, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/unrevealedDilemma.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports an instruction on the dilemma about to be revealed from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { InstructionSpec } from './index';

/**
 * An instruction on the dilemma about to be revealed (#2186, step 3.b), the face-down top card of the dilemma stack, which the
 * use records by its instance id and no log names: `overcome`, James T. Kirk Original Thinker's "to prevent and overcome
 * that dilemma", beneath the attempted mission, face up, never revealed; `stackBottom`, Benjamin Sisko Corporeal
 * Intercessor's "to place that dilemma on the bottom of the dilemma stack", face down; `shuffleStack`, Jean-Luc Picard
 * Bearer of Ill Tidings' "to make that dilemma's owner shuffle and replace the dilemma stack", in the order the page
 * rolled (`withShuffleOrders`), so an undo, a redo and a reload agree. Each needs no input.
 */
export interface UnrevealedDilemmaInstruction {
  kind: 'unrevealedDilemma';
  to: 'overcome' | 'stackBottom' | 'shuffleStack';
}

export const preventAndOvercomeUnrevealed = (): UnrevealedDilemmaInstruction => ({ kind: 'unrevealedDilemma', to: 'overcome' });
export const unrevealedToStackBottom = (): UnrevealedDilemmaInstruction => ({ kind: 'unrevealedDilemma', to: 'stackBottom' });
export const shuffleAndReplaceStack = (): UnrevealedDilemmaInstruction => ({ kind: 'unrevealedDilemma', to: 'shuffleStack' });

export const unrevealedDilemmaSpec: InstructionSpec<UnrevealedDilemmaInstruction> = {
  // It leads a stage of its own, which a trigger runs with no panel (`leadsWithoutInput`).
  follows: () => false,
};
