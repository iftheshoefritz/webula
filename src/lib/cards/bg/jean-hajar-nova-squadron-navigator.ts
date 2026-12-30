import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Jean Hajar Nova Squadron Navigator', [
  selfGain(
    'While this personnel is facing a dilemma, she is attributes +1 and gains Astrometrics, Navigation, Physics, Security and Transporters.',
    {
      span: 'facingDilemma',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Astrometrics', 'Navigation', 'Physics', 'Security', 'Transporters'],
    },
  ),
]);
