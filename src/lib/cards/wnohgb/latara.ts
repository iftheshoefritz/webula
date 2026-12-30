import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Latara', [
  selfGain('While this personnel is attempting a [GQ] mission, she gains Honor and Security.', {
    span: 'attemptingMission',
    skills: ['Honor', 'Security'],
    mission: { quadrant: 'g' },
  }),
]);
