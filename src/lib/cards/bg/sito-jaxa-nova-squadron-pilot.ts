import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Sito Jaxa Nova Squadron Pilot', [
  selfGain(
    'While this personnel is facing a dilemma, she is attributes +1 and gains Engineer, Navigation, Programming, Science, and Transporters.',
    {
      span: 'facingDilemma',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Engineer', 'Navigation', 'Programming', 'Science', 'Transporters'],
    },
  ),
]);
