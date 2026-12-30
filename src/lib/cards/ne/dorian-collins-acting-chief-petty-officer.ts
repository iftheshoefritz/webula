import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Dorian Collins Acting Chief Petty Officer', [
  selfGain(
    'While this personnel is facing a dilemma, she is attributes +1 and gains Anthropology, Engineer, Geology, Honor and Transporters.',
    {
      span: 'facingDilemma',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Anthropology', 'Engineer', 'Geology', 'Honor', 'Transporters'],
    },
  ),
]);
