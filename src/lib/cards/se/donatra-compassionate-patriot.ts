import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Donatra Compassionate Patriot', [
  selfGain('While this personnel is facing a dilemma, she gains Honor and Security.', {
    span: 'facingDilemma',
    skills: ['Honor', 'Security'],
  }),
]);
