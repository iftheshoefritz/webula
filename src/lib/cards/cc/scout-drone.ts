import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Scout Drone', [
  selfGain('While this personnel is attempting an [AQ] mission, he is attributes +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    mission: { quadrant: 'a' },
  }),
]);
