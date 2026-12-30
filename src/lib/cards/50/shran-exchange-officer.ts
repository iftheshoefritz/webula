import { defineCard } from '../model';
import { groupAttemptGain } from '../modifierAbilities';

export default defineCard('Shran Exchange Officer', [
  // (#2966) [SF] is the Starfleet affiliation (#2739), not an icon: each Starfleet Human of his attempting group, for
  // the span of the attempt (Glossary › attempting missions, p. 16). He is Andorian, so not one of them.
  groupAttemptGain('While this personnel is attempting a mission, your [SF] Human personnel present are Integrity +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1 },
    to: { affiliation: 'starfleet', traits: ['human'] },
  }),
]);
