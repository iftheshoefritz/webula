// The data half of the instruction kind `removeDamage` (#3228, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/removeDamage.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a removeDamage from there as before.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { YourShipOf } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * "to remove a Damage card from that ship" (#2019): the player picks a Damage card (`isDamageCard`) placed on the ship
 * the subject's own card is aboard, or on the subject's card itself when it is a ship (#2188, the removal of damage at a
 * headquarters). With `from: 'yourShipsHere'` (#2188), on any of the player's ships on the ship row of the subject's
 * mission: "remove a Damage card from one of your ships here". Not a "may": with a candidate the player must pick one;
 * with none, or with the card not aboard a ship, the instruction has no effect. Rulebook v4, Other Important Rules › Damage
 * (p. 14): "When you remove a damage card, place it in its owner's discard pile. Exception: Any dilemma is returned face
 * up to the bottom of its owner's dilemma pile."
 */
export interface RemoveDamageInstruction {
  kind: 'removeDamage';
  from?: 'yourShipsHere';
  /**
   * "Remove a Damage card on that ship from the game" (#2623, Emergency Repairs): a Damage card on a ship of
   * `yourShipCandidates`, which the player picks with the card. The ship is that order's own pick.
   */
  ship?: YourShipOf;
  /** The Damage card goes out of the game (Glossary › remove from the game, p. 19), not to its owner's discard pile. */
  removeFromGame?: true;
}

export const removeDamage = (from?: RemoveDamageInstruction['from']): RemoveDamageInstruction => ({
  kind: 'removeDamage',
  ...(from ? { from } : {}),
});

// It leads a stage of its own: it waits for the player's input.
export const removeDamageSpec: InstructionSpec<RemoveDamageInstruction> = {
  follows: () => false,
};
