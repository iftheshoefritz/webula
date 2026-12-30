import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('I Need A Little Counseling', [
  // An interrupt of the hand (#2401), offered for the whole attempt, one offer per personnel of the attempting group
  // that has a [TNG] personnel present other than itself to take a skill from.
  usedInAttempt({
    text: 'When your personnel is attempting a mission, he or she gains a skill from your [TNG] personnel present until the end of that mission attempt.',
    label: 'Gain a skill',
    source: 'hand',
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: { kind: 'skillOfPersonnel', test: [{ types: ['personnel'], icons: ['[tng]'] }], where: 'present' },
      },
    ],
  }),
]);
