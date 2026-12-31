// The data half of the instruction kind `takeNamedDilemmas` (#3239, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/takeNamedDilemmas.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a takeNamedDilemmas from there as before.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { InstructionSpec } from './index';

/**
 * Krim Thoughtful Tactician (#2026): "name a dilemma. Choose an opponent to take each copy of that dilemma from his or
 * her dilemma pile, place them beneath your completed mission, then shuffle and replace his or her dilemma pile face
 * down." The opponent is the bot, whose pile is the table's dilemma pile (an order with `needsOpponentDilemmaPile`).
 * "When you name a card, you do so by card title only, not subtitle" (Glossary › naming cards, p. 18). With more than
 * one completed mission the player picks the one; with none the copies stay, and the pile is still shuffled: "you may
 * take that action even if it will have no effect" (Glossary › actions › Effects, p. 15). It stays one instruction (#2332):
 * the name, the take and the shuffle are one stage and one `takeDilemmas` record, which a save replays.
 */
export interface TakeNamedDilemmasInstruction {
  kind: 'takeNamedDilemmas';
  /**
   * "Choose an opponent to take a copy of that dilemma from his or her dilemma pile and remove it from the game. That
   * opponent shuffles and replaces his or her dilemma pile face down." (#2513, Ohhhh! Nothing Happened!): the first copy
   * found in the bot's dilemma pile, the player cannot see the pile, removed from the game (Glossary › remove from the
   * game, p. 19) in place of beneath a completed mission. With no copy nothing is removed, and the pile is still
   * shuffled. It runs in an order or in a trigger's use.
   */
  removeOne?: true;
  /**
   * "Choose an opponent to reveal all copies of that dilemma from his or her dilemma pile. You may remove a copy of that
   * dilemma from the game (or lose 5 points to remove each copy of that dilemma from the game). That opponent shuffles
   * and replaces his or her dilemma pile." (#2620, My Patience Has Limits): every copy in the bot's pile revealed, then
   * the player's choice, none, one copy, or each copy for `losePoints` more points, lost once for every copy. Each copy
   * removed goes out of the game (Glossary › remove from the game, p. 19), and the pile is shuffled. The choice of each
   * copy is refused at a score of 0: "If the cost … requires the player to lose points and that player does not have any
   * points, … that action cannot be taken." (Glossary › lose points, p. 17)
   */
  removeChosen?: { losePoints: number };
}

export const takeNamedDilemmas = (
  options: Pick<TakeNamedDilemmasInstruction, 'removeOne' | 'removeChosen'> = {},
): TakeNamedDilemmasInstruction => ({
  kind: 'takeNamedDilemmas',
  ...options,
});

// It leads a stage of its own: it waits for the player's input.
export const takeNamedDilemmasSpec: InstructionSpec<TakeNamedDilemmasInstruction> = {
  follows: () => false,
};
