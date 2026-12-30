import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard("Miles O'Brien Conn Officer", [
  // (#2826) Each attribute +1 for each point of the span.
  selfGain("While this personnel is attempting a mission, add the span of that mission to this personnel's attributes.", {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    per: { count: 'missionSpan' },
  }),
]);
