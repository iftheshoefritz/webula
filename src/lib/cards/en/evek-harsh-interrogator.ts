import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Evek Harsh Interrogator', [
  // (#2838) A captive is a personnel in the player's brig: "You do not command a personnel in your brig" (Other Important
  // Rules › Brig and Captives, p. 14).
  selfGain('While you have a captive, this personnel gains Biology and Law.', {
    span: 'attemptingMission',
    skills: ['Biology', 'Law'],
    table: { count: 'captives', min: 1 },
  }),
]);
