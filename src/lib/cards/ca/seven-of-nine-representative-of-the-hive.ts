import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Seven of Nine Representative of the Hive', [
  selfGain('While this personnel is facing a dilemma, she is Strength +2 and gains Security.', {
    span: 'facingDilemma',
    attrs: { strength: 2 },
    skills: ['Security'],
  }),
]);
