import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Tim Watters Valiant Captain', [
  selfGain('While this personnel is facing a dilemma, he is attributes +1 and gains Diplomacy, 2 Leadership, Officer and Physics.', {
    span: 'facingDilemma',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    skills: ['Diplomacy', 'Leadership', 'Leadership', 'Officer', 'Physics'],
  }),
]);
