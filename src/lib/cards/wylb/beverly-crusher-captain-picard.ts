import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Beverly Crusher Captain Picard', [
  selfGain('While this personnel is attempting a mission worth 40 or more points, she is attributes +1 and gains Medical.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    skills: ['Medical'],
    mission: { minPoints: 40 },
  }),
]);
