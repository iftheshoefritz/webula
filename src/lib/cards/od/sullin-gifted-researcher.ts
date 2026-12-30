import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Sullin Gifted Researcher', [
  selfGain('While this personnel is attempting a mission worth 50 or more points, she is Cunning +1 and gains 2 Transporters.', {
    span: 'attemptingMission',
    attrs: { cunning: 1 },
    skills: ['Transporters', 'Transporters'],
    mission: { minPoints: 50 },
  }),
]);
