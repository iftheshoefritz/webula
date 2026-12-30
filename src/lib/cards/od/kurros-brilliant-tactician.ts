import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Kurros Brilliant Tactician', [
  selfGain('While this personnel is attempting a mission worth 50 or more points, he is Cunning +1 and gains 2 Leadership.', {
    span: 'attemptingMission',
    attrs: { cunning: 1 },
    skills: ['Leadership', 'Leadership'],
    mission: { minPoints: 50 },
  }),
]);
