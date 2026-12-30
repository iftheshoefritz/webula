import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Strength for Our Struggle', [
  // An interrupt of the hand (#2399): one level of each skill the target has on the table, with no pick.
  usedInAttempt({
    text: 'When your [Maq] personnel is facing a dilemma, he or she gains one of every skill he or she already has until the end of that dilemma.',
    label: 'Gain every skill',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ icons: ['[maq]'] }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'everySkillItHas' }, until: 'dilemma' }],
  }),
]);
