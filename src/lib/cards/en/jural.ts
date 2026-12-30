import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Jural', [
  selfGain('While this personnel is present with a Gul, he gains Physics.', {
    span: 'attemptingMission',
    skills: ['Physics'],
    partner: { anyOf: [{ traits: ['gul'] }], count: 1 },
  }),
]);
