import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Kathryn Janeway Forceful Captain', [
  selfGain('While this personnel is facing a dilemma at a [DQ] mission, she is attributes +4.', {
    span: 'facingDilemma',
    attrs: { integrity: 4, cunning: 4, strength: 4 },
    mission: { quadrant: 'd' },
  }),
]);
