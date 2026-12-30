import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Seven of Nine Ideal Candidate', [
  selfGain('While this personnel is attempting a mission worth 50 or more points, she is Cunning +2 and gains Exobiology.', {
    span: 'attemptingMission',
    attrs: { cunning: 2 },
    skills: ['Exobiology'],
    mission: { minPoints: 50 },
  }),
]);
