import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Gilora Rejal Subspace Researcher', [
  selfGain('While this personnel is facing a dilemma, she gains Physics and Science.', {
    span: 'facingDilemma',
    skills: ['Physics', 'Science'],
  }),
]);
