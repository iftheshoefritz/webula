// The headquarters' play rules of the card definitions (#2106). "Personnel, Ships, and Equipment are played at a
// headquarters mission if that mission's game text allows those cards to be played there. For example: You may play
// [Kli] cards, [NA] cards, and equipment at this mission." (Playing and Drawing Cards › Playing Specific Kinds of
// Cards, p. 9). `playPlaces/headquarters.ts` reads the rules.

import { atThisMissionCardsOf, hostCardsOf, ownPlacesOf } from '../playPlaces/parse';
import type { NoHeadquartersOption } from '../playPlaces';
import { commandsNone } from '../tableView';
import type { AbilityInput, Opener } from './model';

/** A headquarters mission's rule as the card data writes it, "You may play … at this mission.". */
export const headquartersRule = (clause: string): AbilityInput => ({
  clause,
  is: 'continuous',
  opens: { always: true },
  model: { concern: 'place', row: { headquarters: atThisMissionCardsOf(clause) } },
});

/**
 * A headquarters mission's rule that is printed on the card and absent from the card data, which leaves it out of
 * most headquarters' text (#2106). `cardDefinitions.test.ts` accepts the mark on a headquarters' rule and on a Ritual's draw only.
 */
export const printedHeadquartersRule = (clause: string): AbilityInput => ({ ...headquartersRule(clause), printed: true });

/**
 * A host clause the parser reads from the game text, "While this ship is at a [DQ] mission, you may play … aboard this
 * ship." (#3072). It throws on a clause the parser does not read.
 */
export const hostRule = (clause: string, opens: Opener): AbilityInput => ({
  clause,
  is: 'continuous',
  opens,
  model: { concern: 'place', row: { hosts: hostCardsOf(clause) } },
});

/**
 * A clause of the card's own play that the parser reads from the game text, "While …, you may play this ship at your [DQ]
 * mission." (#3074). It throws on a clause the parser does not read.
 */
export const ownPlaceRule = (clause: string, opens: Opener): AbilityInput => ({
  clause,
  is: 'continuous',
  opens,
  model: { concern: 'place', row: { own: ownPlacesOf(clause) } },
});

/** "While you do not command a headquarters mission, …". */
export const NO_HEADQUARTERS: Opener = {
  while: commandsNone({ of: 'missions', headquarters: true } as const, { text: 'you do not command a headquarters mission' }),
};

/**
 * A `reportsto:` value for a deck with no headquarters (#2107), with the cards of the host clause the card prints
 * ("… aboard this ship", "… here", "… at this mission"). The mission the deck must hold is the clause's `{…}`
 * reference, "you may play this ship at {Caretaker's Array}", or `option.at` for a clause that names none.
 */
export const reportsToRule = (
  clause: string,
  option: Omit<NoHeadquartersOption, 'cards'>,
  opens: Opener = { always: true },
): AbilityInput => ({
  clause,
  is: 'continuous',
  opens,
  model: {
    concern: 'place',
    row: {
      reportsTo: {
        ...option,
        at: option.at ?? clause.match(/\{([^}]+)\}/)?.[1],
        cards: hostCardsOf(clause),
      },
    },
  },
});

/**
 * "You cannot command another headquarters mission or {Terrasphere 8}." (#3098): a rule of the deck that the deck
 * builder reads (`deckRules.ts`). The missions it names besides the headquarters are the clause's `{…}` references.
 */
export const noOtherHeadquartersRule = (clause: string): AbilityInput => ({
  clause,
  is: 'continuous',
  opens: { always: true },
  model: {
    concern: 'deck',
    row: { text: clause, noOtherHeadquarters: true, nor: [...clause.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]) },
  },
});
