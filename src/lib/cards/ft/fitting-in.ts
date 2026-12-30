import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Fitting In', [
  // An interrupt of the hand (#2398). "Choose one" is one list of picks: each attribute of each [Fut] personnel
  // present, as the table reads it, and each skill of each [Pa] personnel present, both sources of one copy.
  usedInAttempt({
    text: 'When your personnel is facing a dilemma, choose one for him or her to gain until the end of that dilemma: an attribute from a [Fut] personnel present; or a skill from a [Pa] personnel present.',
    label: 'Gain an attribute or a skill',
    window: 'facingDilemma',
    source: 'hand',
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            { of: { kind: 'present', test: [{ icons: ['[fut]'] }], text: 'a [Fut] personnel present' }, take: { one: 'attribute' } },
            { of: { kind: 'present', test: [{ icons: ['[pa]'] }], text: 'a [Pa] personnel present' }, take: { one: 'skill' } },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
