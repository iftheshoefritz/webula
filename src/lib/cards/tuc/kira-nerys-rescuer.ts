import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { chooseOne, fromDiscardToHand } from '../../effectSteps';

export default defineCard('Kira Nerys Rescuer', [
  // (#2911) "You may choose one" is a "may" choice, whose Skip runs no option. The take is shown to all players
  // (Glossary › discarding, p. 17); with no [Baj] personnel in the discard pile it takes none, and a short deck
  // discards what it holds (Glossary › actions › Effects, p. 15). "Place … in your discard pile" from the deck is a
  // discard: "Discard means that the card comes from a player's hand or deck." (Play and Draw Cards › Important Game
  // Terms, p. 9).
  whenPlayed(
    'When you play this personnel, you may choose one: take up to two of your [Baj] personnel from your discard pile into hand; or place the bottom two cards of your deck in your discard pile.',
    {
      steps: [
        {
          ...chooseOne(
            {
              text: 'take up to two of your [Baj] personnel from your discard pile into hand',
              steps: [fromDiscardToHand(2, '[Baj] personnel', [{ types: ['personnel'], affiliations: ['bajoran'] }])],
            },
            {
              text: 'place the bottom two cards of your deck in your discard pile',
              steps: [{ kind: 'discard', of: { kind: 'drawDeckBottom', count: 2 } }],
            },
          ),
          may: true,
        },
      ],
      text: 'You may choose one: take up to two of your [Baj] personnel from your discard pile into hand; or place the bottom two cards of your deck in your discard pile.',
    },
  ),
]);
