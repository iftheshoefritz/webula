// The data half of the instruction kind `join` (#3226, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/join.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a join from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { InstructionSpec } from './index';

/**
 * The verb join (#2726): one ship of the player's joins the engagement in progress, with the personnel aboard it. "Only
 * staffed ships may join an engagement." (Other Important Rules › Engagements, p. 14) The ship is staffed, at the
 * engagement's mission, and not involved yet. It answers `engagement.begins`, before the result, so the total, the stop
 * at the end and the `inEngagement` span read it among the involved ships (its game half, `game/instructions/join.ts`). Which ship:
 * - `another`: "another one of your ships at that mission joins the engagement." (Render Assistance): the player picks;
 * - `aboard`: "if this personnel is aboard a ship, that ship may join that engagement." (Kurn Squadron Commander): the
 *   ship the trigger's card is aboard, with no input.
 */
export interface JoinInstruction {
  kind: 'join';
  ship: 'another' | 'aboard';
}

/** The verb join (#2726): a ship of the player's joins the engagement in progress. */
export const joinEngagement = (ship: JoinInstruction['ship']): JoinInstruction => ({ kind: 'join', ship });

export const joinSpec: InstructionSpec<JoinInstruction> = {
  // A join leads its stage, `aboard` too, which a trigger runs with no panel (`leadsWithoutInput`).
  follows: () => false,
};
