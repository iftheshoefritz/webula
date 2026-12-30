import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Bevvox Ancient Intellect', [
  selfGain('While this personnel is attempting a mission worth 50 or more points, he is Cunning +1 and gains 2 Anthropology.', {
    span: 'attemptingMission',
    attrs: { cunning: 1 },
    skills: ['Anthropology', 'Anthropology'],
    mission: { minPoints: 50 },
  }),
]);
