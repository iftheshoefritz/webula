import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Charles Tucker III "Trip"', [
  selfGain('While this personnel is facing a dilemma, he gains Leadership and Security.', {
    span: 'facingDilemma',
    skills: ['Leadership', 'Security'],
  }),
]);
