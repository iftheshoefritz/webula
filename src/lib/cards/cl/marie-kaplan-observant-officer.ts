import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Marie Kaplan Observant Officer', [
  // (#2837) "At a [DQ] mission", attempting it or not (`here`), so the table shows the skills too. Her Medical becomes 2.
  selfGain('While this personnel is at a [DQ] mission, she gains Biology and Medical.', {
    span: 'attemptingMission',
    skills: ['Biology', 'Medical'],
    mission: { quadrant: 'd' },
    here: true,
  }),
]);
