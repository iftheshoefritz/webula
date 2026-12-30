import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Bronok', [
  selfGain('While this personnel is attempting a mission worth 30 or fewer points, he is attributes +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    mission: { maxPoints: 30 },
  }),
]);
