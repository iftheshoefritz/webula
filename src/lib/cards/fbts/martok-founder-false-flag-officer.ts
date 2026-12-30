import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Martok Founder False Flag Officer', [
  // (#3020) A change of what meets a requirement, not of an attribute: each Integrity requirement of a dilemma he faces and
  // of the mission is met by the Strength total when that is higher ("you may"), while he is unstopped. The play reads it,
  // so there is nothing to tap. Execute Orders › Checking Mission Requirements, p. 12: "You meet an attribute requirement
  // by totaling all your personnel remaining in the attempt."
  selfGain('While this personnel is attempting a mission, you may meet Integrity requirements with Strength instead.', {
    span: 'attemptingMission',
    meets: { required: 'integrity', by: 'strength' },
  }),
]);
