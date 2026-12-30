import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Wesley Crusher Nova Squadron Pilot', [
  // (#2837) A partner is another personnel, so his own Cadet does not count. His Navigation becomes 2.
  selfGain('While this personnel is present with your Cadet, he loses Honor and gains Navigation and Treachery.', {
    span: 'attemptingMission',
    skills: ['Navigation', 'Treachery'],
    loses: ['Honor'],
    partner: { anyOf: [{ traits: ['cadet'] }], count: 1 },
  }),
]);
