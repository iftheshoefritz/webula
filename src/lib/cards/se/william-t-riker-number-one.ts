import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('William T. Riker Number One', [
  selfGain('While this personnel is facing a dilemma, he gains Anthropology and Security.', {
    span: 'facingDilemma',
    skills: ['Anthropology', 'Security'],
  }),
]);
