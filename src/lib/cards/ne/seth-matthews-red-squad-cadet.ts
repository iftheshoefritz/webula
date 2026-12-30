import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Seth Matthews Red Squad Cadet', [
  selfGain('While this personnel is facing a dilemma, he gains Exobiology and Science.', {
    span: 'facingDilemma',
    skills: ['Exobiology', 'Science'],
  }),
]);
