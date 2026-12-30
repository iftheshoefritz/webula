import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Julian Bashir Visiting Colleague', [
  selfGain('While this personnel is present with an Android, he gains Engineer and Programming.', {
    span: 'attemptingMission',
    skills: ['Engineer', 'Programming'],
    partner: { anyOf: [{ traits: ['android'] }], count: 1 },
  }),
]);
