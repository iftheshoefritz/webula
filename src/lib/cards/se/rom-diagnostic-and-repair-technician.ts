import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Rom Diagnostic and Repair Technician', [
  selfGain('While this personnel is facing a dilemma, he is attributes +1 and gains Astrometrics, Honor, Physics.', {
    span: 'facingDilemma',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    skills: ['Astrometrics', 'Honor', 'Physics'],
  }),
]);
