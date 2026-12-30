import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Riley Shepard Confident Cadet', [
  selfGain('While this personnel is facing a dilemma, he is attributes +1 and gains Biology, 2 Navigation, Programming and Security.', {
    span: 'facingDilemma',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    skills: ['Biology', 'Navigation', 'Navigation', 'Programming', 'Security'],
  }),
]);
