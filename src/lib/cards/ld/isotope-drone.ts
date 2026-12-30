import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Isotope Drone', [
  selfGain('While this personnel is attempting a mission worth 50 or more points, he is attributes +2.', {
    span: 'attemptingMission',
    attrs: { integrity: 2, cunning: 2, strength: 2 },
    mission: { minPoints: 50 },
  }),
]);
