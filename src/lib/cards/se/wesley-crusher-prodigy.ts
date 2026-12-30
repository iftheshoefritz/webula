import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Wesley Crusher Prodigy', [
  selfGain('While this personnel is facing a dilemma, he gains Engineer, Exobiology, Navigation and Science.', {
    span: 'facingDilemma',
    skills: ['Engineer', 'Exobiology', 'Navigation', 'Science'],
  }),
]);
