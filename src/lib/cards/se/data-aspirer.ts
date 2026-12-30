import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Data Aspirer', [
  selfGain('While this personnel is facing a dilemma, he is Integrity +2 and gains Honor.', {
    span: 'facingDilemma',
    attrs: { integrity: 2 },
    skills: ['Honor'],
  }),
]);
