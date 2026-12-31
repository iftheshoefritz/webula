// The data half of the instruction kind `searchDilemmaPile` (#3239, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/searchDilemmaPile.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a searchDilemmaPile from there as before.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { InstructionSpec } from './index';

/**
 * "search your dilemma pile, choose a dilemma, and place it aside. Then shuffle and replace your dilemma pile and place
 * that dilemma on top of your dilemma pile." (#2152, Not Easily Avoided): the player picks one dilemma of the dilemma
 * pile; the rest are shuffled in the order the action carries, and the chosen one goes on top. With an empty pile the
 * instruction takes no pick and has no effect.
 */
export interface SearchDilemmaPileInstruction {
  kind: 'searchDilemmaPile';
  /**
   * Only a dilemma that costs no more than a number read from the instructions before it (#2664, Machinations' "choose a dilemma
   * that costs no more than the number of dilemmas you removed"): `removedDilemmas`, the drawn dilemmas an earlier stage
   * of the effect removed from the game. With no dilemma that qualifies the pile is shown, none is picked, and it is still
   * shuffled ("perform as much as you can", Glossary › actions › Effects, p. 15).
   */
  costAtMost?: 'removedDilemmas' | number;
  /**
   * Only a dilemma that costs at least this (#2911, Ajur Temporal Thief's "a dilemma that costs 3 or more"); a fixed
   * `costAtMost` is Boratus Temporal Thief's "3 or less". With none that qualifies the pile is still shuffled, as above.
   */
  costAtLeast?: number;
  /**
   * A search the player may skip (#2911, the Temporal Thieves' "you may search your dilemma pile"): its Skip searches
   * nothing and shuffles nothing.
   */
  may?: true;
  /**
   * Where the chosen dilemma goes: the top of the dilemma pile when absent, or with `dilemmaStackTop` (#2664) the front of
   * the dilemma stack, "Place the chosen dilemma on the top of your dilemma stack.".
   */
  to?: 'dilemmaStackTop';
}

export const searchDilemmaPile = (): SearchDilemmaPileInstruction => ({ kind: 'searchDilemmaPile' });

// It leads a stage of its own: it waits for the player's input.
export const searchDilemmaPileSpec: InstructionSpec<SearchDilemmaPileInstruction> = {
  follows: () => false,
};
