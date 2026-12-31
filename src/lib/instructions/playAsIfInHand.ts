// The data half of the instruction kind `playAsIfInHand` (#3228, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/playAsIfInHand.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a playAsIfInHand from there as before.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * A play from a source other than the hand, "as if they were in your hand" (#2912, `playAsIfInHand`): up to `upTo` cards
 * of the discard pile that pass `test`, played through the table's own play while the effect lasts. Only the discard
 * pile is modelled.
 */
export interface PlayAsIfInHandInstruction {
  kind: 'playAsIfInHand';
  source: { kind: 'discardPile' };
  upTo: number;
  test: DownloadTest[];
  /** Its words for the panel and the log: "Klingon personnel". */
  testText: string;
  may?: boolean;
}

/** Up to `upTo` plays of the cards of the discard pile that pass `test`, as if they were in hand (#2912), a "may". */
export const playFromDiscardAsIfInHand = (upTo: number, testText: string, test: DownloadTest[]): PlayAsIfInHandInstruction => ({
  kind: 'playAsIfInHand',
  source: { kind: 'discardPile' },
  upTo,
  test,
  testText,
  may: true,
});

// It leads a stage of its own: it waits for the player's input.
export const playAsIfInHandSpec: InstructionSpec<PlayAsIfInHandInstruction> = {
  follows: () => false,
};
