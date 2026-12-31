// The data half of the instruction kind `flipPile` (#3227, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/flipPile.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a flip of a dilemma pile from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { InstructionSpec } from './index';

/**
 * "Flip a dilemma pile." (#2640, Quick Trip): the table's dilemma pile turned over, its order reversed, the bottom card
 * on top. Temporal Incursion defines the flip: "(Cards that were face up on the bottom of your dilemma pile become face
 * down on the top.)", so the pile stays face down as the zone keeps it. In a bot game the pile is the bot's, in a game
 * of one player the player's own: "a dilemma pile" is either. It needs no input, so a take runs it at once.
 */
export interface FlipPileInstruction {
  kind: 'flipPile';
  pile: 'dilemmaPile';
}

export const flipDilemmaPile = (): FlipPileInstruction => ({ kind: 'flipPile', pile: 'dilemmaPile' });

export const flipPileSpec: InstructionSpec<FlipPileInstruction> = {
  follows: () => true,
};
