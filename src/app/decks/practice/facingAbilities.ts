// Where the button of a "While … facing a dilemma" ability shows (#3117).

import { isPersonnelCard } from './attemptAbilities';
import type { CardInstance } from './tableReducer';

// One ability of one card, with its picks (`useEffectOffers`). `cardId` is the card that has the ability, and a pick
// can name another one.
export interface FacingAbility {
  key: string;
  cardId: string;
  name: string;
  title: string;
  picks: { key: string; text: string; onPick: () => void }[];
}

/**
 * The abilities split by where their button shows: on the card of a personnel among `rowCards`, the cards of the attempt
 * row, by card id, or in the dilemma stack. With no row on the screen, every ability is the stack's.
 */
export function splitFacingAbilities(
  abilities: FacingAbility[],
  rowCards: CardInstance[],
): { row: Map<string, FacingAbility[]>; stack: FacingAbility[] } {
  const personnel = new Set(rowCards.filter(isPersonnelCard).map((c) => c.id));
  const row = new Map<string, FacingAbility[]>();
  const stack: FacingAbility[] = [];
  for (const ability of abilities) {
    if (personnel.has(ability.cardId)) row.set(ability.cardId, [...(row.get(ability.cardId) ?? []), ability]);
    else stack.push(ability);
  }
  return { row, stack };
}
