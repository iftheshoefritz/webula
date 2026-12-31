// The data half of the instruction kind `nameCard` (#3228, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/nameCard.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a nameCard from there as before.
//
// This file imports no value from `effectSteps.ts`, only types.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';

/** A card type a `cardTitle` selector of `nameCard` filters on (#2321). */
export type NameableCardType = 'dilemma' | 'event' | 'personnel';

/** What a `nameCard` instruction names (#2024). */
export type NameCardOf =
  // Any dilemma title: the bot's in a bot game, every dilemma title of the card data otherwise (`nameableDilemmaTitles`).
  | { kind: 'dilemma' }
  // Any title of the card data of one of `types`, each type in turn, or of any type when absent, by card title
  // (`nameableCardTitles`): "name a dilemma or an event" (#1789, Self-Replicating Roadblock), "name a personnel" (#2150,
  // Sendrii System), "name a card" (#2190, Sensing a Trap). Unless `types` leaves out dilemmas, the bot's dilemmas
  // come first in a bot game.
  | { kind: 'cardTitle'; types?: NameableCardType[] }
  // The card title of a personnel the player commands, stopped or not, never the brig, that passes `test` and has no
  // species of `notSpecies`, lowercased: "a unique personnel you command (except a Hologram)".
  // With `present` (#3054, Marouk Placing Orders' "one of your unique personnel present"), only one of the away team or
  // crew of the card that names it, that card too.
  | { kind: 'commandedPersonnel'; test: DownloadTest[]; notSpecies?: string[]; text: string; present?: true }
  // The card title of a dilemma beneath one of the player's missions (#2920, `dilemmasBeneathMissionsTitles`): "name a
  // dilemma that is beneath one of your missions" (Two of Two Adaptation Drone). "Each dilemma beneath a mission is an
  // overcome dilemma." (Glossary › dilemmas, p. 17) Every mission of the solo table is the player's.
  | { kind: 'beneathYourMissions' }
  // A region (#2954, `nameableRegions`), the name of a "Region: X" keyword of the card data in its printed case: Wixiban
  // Old Friend's "When you play this personnel, name a region."
  | { kind: 'region' };

/**
 * A recorded name (#2024): "Name a dilemma." The player names a card by its card title alone, "When you name a card,
 * you do so by card title only, not subtitle." (Glossary › naming cards, p. 18), and the name is kept on the order's
 * card (`CardInstance.named`), as a `chooseValue` of a skill keeps its skill: any move of the card clears it, and a second use
 * replaces it, "This effect lasts until this order is executed again."
 */
export interface NameCardInstruction {
  kind: 'nameCard';
  of: NameCardOf;
  /**
   * The name lasts until the end of this turn (#2920): kept with the turn it was named in (`CardInstance.namedTurn`), as
   * a `nameDilemma` cost choice's (#2141), so a move inside play keeps it and `namedFacedThisTurn` reads it. "This effect
   * lasts until the end of this turn." (Two of Two Adaptation Drone) With `inPlay` (#2954), the name lasts while the card
   * stays in play (`CardInstance.namedInPlay`): a move between two places in play keeps it, and a move out of play clears
   * it. Wixiban Old Friend's region, which his later attempts read.
   */
  until?: 'turn' | 'inPlay';
}

export const nameCard = (of: NameCardOf, until?: NameCardInstruction['until']): NameCardInstruction => ({
  kind: 'nameCard',
  of,
  ...(until ? { until } : {}),
});

// It leads a stage of its own: it waits for the player's input.
export const nameCardSpec: InstructionSpec<NameCardInstruction> = {
  follows: () => false,
};
