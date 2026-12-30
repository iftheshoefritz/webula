import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Rise to the Occasion', [
  // An interrupt of the hand (#2598). The cost discards any other card of the hand. "That costs 1 or less" is the
  // printed cost of an unstopped personnel present (`costBelow: 2`).
  usedInAttempt({
    text: 'When your personnel is facing a dilemma, discard a card from hand to make him or her gain all skills on one of your personnel present that costs 1 or less. This effect lasts until the end of that dilemma.',
    label: 'Gain skills',
    window: 'facingDilemma',
    source: 'hand',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            {
              of: { kind: 'present', test: [{ costBelow: 2 }], text: 'one of your personnel present that costs 1 or less' },
              take: { all: ['skills'] },
            },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
