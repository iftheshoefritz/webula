// The data half of the instruction kind `beginSegment` (#3227, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/beginSegment.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a begin of a segment from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { InstructionSpec } from './index';

/**
 * "Begin your Discard Excess Cards segment (you may keep any number of cards in hand)." (#2640, Quick Trip): the turn
 * moves to `segment`, as the next-segment button moves it. With `handLimit: 'any'` no card of the hand is over the limit
 * until the end of the turn (the table's `handLimit`, which `nextTurn` clears), so the segment asks for no discard:
 * "If you have more than seven cards in your hand, you must choose and discard cards until you have only seven."
 * (Discard Excess Cards, p. 13). It needs no input, so a take runs it at once.
 */
export interface BeginSegmentInstruction {
  kind: 'beginSegment';
  segment: 'discard';
  handLimit?: 'any';
}

export const beginDiscardKeepingAnyHand = (): BeginSegmentInstruction => ({ kind: 'beginSegment', segment: 'discard', handLimit: 'any' });

export const beginSegmentSpec: InstructionSpec<BeginSegmentInstruction> = {
  follows: () => true,
};
