import { defineCard } from '../model';
import { groupFacingGain } from '../modifierAbilities';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';

export default defineCard('Harry Kim Eager to Please', [
  // (#2972) Each Programming personnel of his attempting group, he too, while the attempted mission is a [DQ] mission.
  groupFacingGain(
    'While this personnel is facing a dilemma at a [DQ] mission, each of your Programming personnel present is attributes +1.',
    {
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      mission: { quadrant: 'd' },
      to: { skills: [SKILL_INDEX.programming] },
    },
  ),
]);
