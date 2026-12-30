import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Cyber Drone', [
  selfGain('While this personnel is attempting a [DQ] mission, he is attributes +2.', {
    span: 'attemptingMission',
    attrs: { integrity: 2, cunning: 2, strength: 2 },
    mission: { quadrant: 'd' },
  }),
]);
