import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Yelgrun Blunt Negotiator', [
  // (#3055, 18c-2 of #2836) The cost kills a [Dom] non-Changeling personnel of his away team or crew (`present`); the text
  // has no "another", so he may kill himself, as John Frederick Paxton Man of His Word may. The hand is shuffled and
  // exchanged whole for as many cards of the bottom of the draw deck: both sides leave before either arrives, so no card
  // of the hand comes back. "When one card is exchanged for another, any effects that were about to happen to the
  // original card are transferred to the replacement." (Glossary › exchange, p. 17) Each opponent's half is not
  // reachable on the solo table (#2242): only the player's hand is exchanged.
  ordered({
    text: 'Kill your [Dom] non-Changeling present to make each player shuffle his or her hand and exchange it for an equal number of cards from the bottom of his or her deck.',
    cost: [
      {
        kind: 'kill',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], affiliations: ['dominion'], notSpecies: ['changeling'] }],
          present: true,
          text: 'your [Dom] non-Changeling present',
        },
      },
    ],
    steps: [
      {
        kind: 'exchange',
        original: { place: { kind: 'hand' }, all: true },
        replacement: { place: { kind: 'drawDeckBottom' } },
      },
    ],
  }),
]);
