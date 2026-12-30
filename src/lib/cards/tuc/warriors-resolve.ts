import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard("Warrior's Resolve", [
  // (#2689) An interrupt's order, used from the hand, which plays it (Execute Orders, p. 10). The removal is one card of
  // the discard pile at random, with no pick, the cards removed from the game already left out (Glossary › selections,
  // p. 19: "shuffle together all eligible cards … and let your opponent indicate a single card, at random"); an empty
  // discard pile removes nothing (Glossary › actions › Effects, p. 15). A removed [Kli] personnel's printed cost goes
  // to the Range, Weapons and Shields of each [Kli] ship the player commands at the use, keyed to its ship, until
  // `nextTurn`; any other card gives none. The interrupt leaves the resolving zone for the bottom of the draw deck.
  ordered({
    text: "Randomly select a card in your discard pile to be removed from the game. If that card was a [Kli] personnel, add that personnel's cost to the attributes of each of your [Kli] ships until the end of turn. Place this interrupt on the bottom of your deck.",
    cost: [],
    toDeckBottom: true,
    steps: [
      { kind: 'removeFromGame', of: { kind: 'randomFromSource', source: { kind: 'discardPile' } } },
      {
        kind: 'modify',
        of: { kind: 'commandedShips', test: [{ types: ['ship'], affiliations: ['klingon'] }] },
        changes: {},
        byPickedCost: { test: [{ types: ['personnel'], affiliations: ['klingon'] }], on: ['range', 'weapons', 'shields'] },
        text: "if that card was a [Kli] personnel, add that personnel's cost to the attributes of each of your [Kli] ships until the end of turn",
      },
    ],
  }),
]);
