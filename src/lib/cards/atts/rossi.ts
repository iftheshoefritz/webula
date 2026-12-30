import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Rossi', [
  // A counted gain (#2965) at a mission that prints the [SF] icon: the dilemmas beneath it as the attempt starts.
  selfGain('While attempting a [SF] mission, this personnel is attributes +1 for each dilemma beneath this mission (limit +5).', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    mission: { missionIcons: ['[sf]'] },
    per: { count: 'dilemmasBeneath' },
    limit: 5,
  }),
]);
