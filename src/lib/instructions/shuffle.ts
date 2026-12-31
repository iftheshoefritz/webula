// The data half of the instruction kind `shuffle` (#3225, #3167): its types, its builders and its spec. The game half
// is `src/app/decks/practice/game/instructions/shuffle.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a shuffle from there as before.

import type { InstructionSpec } from './index';

export interface ShuffleInstruction {
  kind: 'shuffle';
  /** The dilemma pile instead of the draw deck (#2152): "shuffle your dilemma pile". */
  pile?: 'dilemmaPile';
  /** The hand first into the draw deck (#2148, Obrist Temporal Tactician): "shuffle your hand into your deck". */
  withHand?: true;
  /**
   * A shuffle the player may skip, a stage of its own: of the hand (#2175, Briori Sector), or of the dilemma pile (#2645,
   * And Raise You's "You may then make that opponent shuffle his or her dilemma pile").
   */
  may?: true;
  /** The type of card whose presence in the hand refuses the shuffle (#2175): "If you do not reveal an interrupt". */
  unlessHandHolds?: string;
}

export const shuffle = (): ShuffleInstruction => ({ kind: 'shuffle' });
export const shuffleHandIntoDeck = (): ShuffleInstruction => ({ kind: 'shuffle', withHand: true });
export const mayShuffleHandIntoDeckUnless = (type: string): ShuffleInstruction => ({
  kind: 'shuffle',
  withHand: true,
  may: true,
  unlessHandHolds: type,
});
export const shuffleDilemmaPile = (opts: { may?: boolean } = {}): ShuffleInstruction => ({
  kind: 'shuffle',
  pile: 'dilemmaPile',
  ...(opts.may ? { may: true } : {}),
});

export const shuffleSpec: InstructionSpec<ShuffleInstruction> = {
  // A shuffle runs with the instruction before it; a "may" shuffle leads a stage of its own.
  follows: (step) => !step.may,
};
