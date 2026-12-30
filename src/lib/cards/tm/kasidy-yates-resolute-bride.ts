import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Kasidy Yates Resolute Bride', [
  // A copy of one skill of a [Baj] personnel of the discard pile, read on its printed card.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may discard a Prophet card from hand to make her gain a skill on a [Baj] personnel in your discard pile until the end of that mission attempt.',
    label: 'Gain a skill of a [Baj] personnel',
    window: 'facingDilemma',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ keywords: ['prophet'] }], text: 'a Prophet card' } }],
    steps: [
      {
        kind: 'gain',
        target: 'self',
        of: {
          kind: 'copy',
          from: [
            {
              of: {
                kind: 'discardPile',
                test: [{ types: ['personnel'], affiliations: ['bajoran'] }],
                text: 'a [Baj] personnel in your discard pile',
              },
              take: { one: 'skill' },
            },
          ],
        },
        until: 'attempt',
      },
    ],
  }),
]);
