import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Jadzia Dax Science Officer', [
  selfGain('While this personnel is facing a dilemma, she gains Geology and Physics.', {
    span: 'facingDilemma',
    skills: ['Geology', 'Physics'],
  }),
]);
