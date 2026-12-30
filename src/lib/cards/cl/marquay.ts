import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Marquay', [
  // (#2826) His Security and Treachery become 2, also when the third dilemma is overcome in this attempt.
  selfGain(
    'While this personnel is attempting a mission, if there are three or more dilemmas overcome beneath that mission, he gains Security and Treachery.',
    { span: 'attemptingMission', skills: ['Security', 'Treachery'], mission: { minBeneath: 3 } },
  ),
]);
