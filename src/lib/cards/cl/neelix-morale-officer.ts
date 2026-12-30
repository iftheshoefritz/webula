import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Neelix Morale Officer', [
  selfGain('While facing a dilemma at a [DQ] mission, this personnel gains Acquisition and Honor.', {
    span: 'facingDilemma',
    skills: ['Acquisition', 'Honor'],
    mission: { quadrant: 'd' },
  }),
]);
