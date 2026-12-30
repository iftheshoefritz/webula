import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Selar Frontier Physician', [
  selfGain('While this personnel is attempting a planet mission, she gains Programming.', {
    span: 'attemptingMission',
    skills: ['Programming'],
    mission: { missiontype: 'p' },
  }),
]);
