import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Nadia Myers', [
  selfGain('While you command a completed space mission, this personnel gains Navigation.', {
    span: 'attemptingMission',
    skills: ['Navigation'],
    table: { count: 'completedMissions', missiontype: 's', min: 1 },
  }),
  selfGain('While you command two completed space missions, this personnel is attributes +2.', {
    span: 'attemptingMission',
    attrs: { integrity: 2, cunning: 2, strength: 2 },
    table: { count: 'completedMissions', missiontype: 's', min: 2 },
  }),
]);
