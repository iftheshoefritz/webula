import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('The Doctor Shmullus', [
  selfGain('While you do not command a completed mission, this personnel gains Medical and Programming.', {
    span: 'attemptingMission',
    skills: ['Medical', 'Programming'],
    table: { count: 'completedMissions', max: 0 },
  }),
]);
