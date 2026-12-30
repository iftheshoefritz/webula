import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Dr. Leah Brahms Holographic Representation', [
  selfGain('While this personnel is attempting a space mission, she is attributes +1 and gains Engineer.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    skills: ['Engineer'],
    mission: { missiontype: 's' },
  }),
]);
