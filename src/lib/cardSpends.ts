// The spends of counters of a card placed on a ship (#3284): Chaotic Space's "You may spend four counters to remove this
// card from the game." It is the mission's spend (`MissionSpendModel`, #1754, #2098) of another source: one offer for
// each copy placed on one of the player's ships, in the Play and Draw segment, while the turn has the counters left.
// Rulebook v4, 1. Play and Draw Cards (p. 8): "You have seven counters to spend each turn … so long as you do not spend
// more than seven counters per turn." `missionSpendOffersOf` (`game/effectSteps.ts`) gives both kinds of offer, and one
// `missionSpend` entry records either. The rows are in the card definitions (`src/lib/cards/`).

import { cardTitleOf } from './cardTitle';
import { indexOf } from './cards';
import type { Instruction } from './effectSteps';

export interface CardSpendRow {
  title: string;
  /** Where the card is when it offers the spend: placed on one of the player's ships. */
  source: 'placedOnShip';
  counters: number;
  /** Run as the spend's stages; `removeFromGame` of `sourceCard` is the card itself. */
  steps: Instruction[];
}

// Definition order; an offer is read by the card's title.
export const CARD_SPEND_ROWS: readonly CardSpendRow[] = indexOf('spend');

const BY_TITLE = new Map<string, CardSpendRow>(CARD_SPEND_ROWS.map((r) => [cardTitleOf(r.title).toLowerCase(), r]));

/** The spend row of the card named `name`, any version of its title, or undefined. */
export const cardSpendOf = (name: string | null | undefined): CardSpendRow | undefined =>
  typeof name === 'string' ? BY_TITLE.get(cardTitleOf(name).toLowerCase()) : undefined;
