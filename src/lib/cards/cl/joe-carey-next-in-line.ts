import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Joe Carey Next In Line', [
  // The dilemmas beneath the attempted mission as the bot builds its attempt (#2964): one overcome and placed there
  // during the attempt does not lower the count the attempt began with.
  selfGain('While this personnel is attempting a mission, if there are three or less dilemmas beneath that mission, he is attributes +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    mission: { maxBeneath: 3 },
  }),
]);
