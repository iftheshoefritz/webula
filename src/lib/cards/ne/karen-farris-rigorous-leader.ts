import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Karen Farris Rigorous Leader', [
  selfGain(
    'While this personnel is facing a dilemma, she is attributes +1 and gains Astrometrics, Engineer, Leadership, Officer, and Security.',
    {
      span: 'facingDilemma',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Astrometrics', 'Engineer', 'Leadership', 'Officer', 'Security'],
    },
  ),
]);
