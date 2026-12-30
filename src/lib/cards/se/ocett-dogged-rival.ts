import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Ocett Dogged Rival', [
  // (#2910) The discard before "to" is the cost (Glossary › actions, p. 15), a "may" step with the place after it, as
  // Broca's: paid in full or refused, so with an empty deck the stage is refused, and a Skip places nothing. "Any other
  // card": the place never offers the card the cost discarded (`otherThanCostDiscarded`).
  whenPlayed(
    'When you play this personnel, you may discard the top card of your deck to place any other card from your discard pile on top of your deck.',
    {
      steps: [
        { kind: 'discard', of: { kind: 'drawDeckTop', count: 1, cost: true }, may: true },
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'discardPile' },
            upTo: 1,
            exactly: true,
            otherThanCostDiscarded: true,
            testText: 'any other card',
          },
          to: { kind: 'drawDeckTop' },
        },
      ],
      text: 'You may discard the top card of your deck to place any other card from your discard pile on top of your deck.',
    },
  ),
]);
