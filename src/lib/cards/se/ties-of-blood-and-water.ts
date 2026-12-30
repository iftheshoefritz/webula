import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Ties of Blood and Water', [
  // An interrupt of the hand (#2598), The Promise's shape: the skills of a [Baj] personnel in the discard pile, read on
  // its printed card, until the end of that dilemma.
  usedInAttempt({
    text: 'When your [Baj] personnel is facing a dilemma, he or she gains all skills on a [Baj] personnel in your discard pile. This effect lasts until the end of that dilemma.',
    label: 'Gain skills',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ affiliations: ['bajoran'] }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            {
              of: { kind: 'discardPile', test: [{ types: ['personnel'], affiliations: ['bajoran'] }], text: 'a [Baj] personnel' },
              take: { all: ['skills'] },
            },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
