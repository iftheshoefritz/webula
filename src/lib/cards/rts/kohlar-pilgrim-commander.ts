import { defineCard } from '../model';
import { groupAttemptGain } from '../modifierAbilities';

export default defineCard('Kohlar Pilgrim Commander', [
  // (#2966) Each Klingon of his attempting group, he too, while the attempted mission is a [DQ] mission (Glossary ›
  // attempting missions, p. 16).
  groupAttemptGain('While this personnel is attempting a [DQ] mission, each of your Klingon personnel present is attributes +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    mission: { quadrant: 'd' },
    to: { traits: ['klingon'] },
  }),
]);
