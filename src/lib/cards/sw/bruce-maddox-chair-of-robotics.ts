import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Bruce Maddox Chair of Robotics', [
  selfGain('While this personnel is present with an Android, he is attributes +1 and gains Exobiology and Science.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    skills: ['Exobiology', 'Science'],
    partner: { anyOf: [{ traits: ['android'] }], count: 1 },
  }),
]);
