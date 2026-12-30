import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Hoshi Sato Uneasy Educator', [
  // (#2826) The skills count again for the mission's requirements: only a dilemma is faced.
  selfGain('While facing a dilemma, this personnel loses Anthropology and Science.', {
    span: 'facingDilemma',
    loses: ['Anthropology', 'Science'],
  }),
]);
