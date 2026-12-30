import { defineCard } from '../model';
import { crewAttemptGain } from '../modifierAbilities';

// (#2967) The ship's gain to each [DS9] personnel of its crew while the crew attempts a mission: a space mission, since
// "A space mission is attempted by all of your unstopped personnel aboard your choice of your unstopped ships at that
// mission" (Order – Attempt a Mission, p. 11). The dilemmas beneath the mission are those the attempt began with, as
// for Joe Carey Next In Line. The card data writes "hasfewer".
export default defineCard('U.S.S. Centaur Patrolling Ship', [
  crewAttemptGain(
    'While your [DS9] personnel aboard is attempting a mission that hasfewer than four dilemmas beneath it, he or she is attributes +1.',
    {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      mission: { maxBeneath: 3 },
      who: { icons: ['[ds9]'] },
    },
  ),
]);
