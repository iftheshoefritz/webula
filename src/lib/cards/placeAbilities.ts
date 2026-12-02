// The headquarters' play rules of the card definitions (#2106). "Personnel, Ships, and Equipment are played at a
// headquarters mission if that mission's game text allows those cards to be played there. For example: You may play
// [Kli] cards, [NA] cards, and equipment at this mission." (Playing and Drawing Cards › Playing Specific Kinds of
// Cards, p. 9). `playPlaces/headquarters.ts` reads the rules.

import { atThisMissionCardsOf } from '../playPlaces/parse';
import type { AbilityInput } from './model';

/** A headquarters mission's rule as the card data writes it, "You may play … at this mission.". */
export const headquartersRule = (clause: string): AbilityInput => ({
  clause,
  is: 'continuous',
  opens: { always: true },
  model: { concern: 'place', row: { headquarters: atThisMissionCardsOf(clause) } },
});

/**
 * A headquarters mission's rule that is printed on the card and absent from the card data, which leaves it out of
 * most headquarters' text (#2106). `cardDefinitions.test.ts` accepts the mark on a headquarters' rule only.
 */
export const printedHeadquartersRule = (clause: string): AbilityInput => ({ ...headquartersRule(clause), printed: true });
