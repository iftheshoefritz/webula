import { groupAttemptGain } from '../modifierAbilities';
import { defineCard } from '../model';

export default defineCard('Three of Twelve Specialty Drone', [
  // (#2966) Each unique personnel of her attempting group, she too, for the span of the attempt (Glossary › attempting
  // missions, p. 16).
  groupAttemptGain('While this personnel is attempting a mission, each of your unique personnel present is attributes +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    to: { unique: true },
  }),
]);
