import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('William T. Riker Wistful Admiral', [
  selfGain('While this personnel is attempting a space mission, he is attributes +1 and gains Diplomacy and Law.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    skills: ['Diplomacy', 'Law'],
    mission: { missiontype: 's' },
  }),
]);
