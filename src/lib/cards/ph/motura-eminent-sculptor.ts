import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Motura Eminent Sculptor', [
  // (#2837) "Every skill he already has" is read as his printed six, one more level of each: a skill another card gives
  // him is not doubled.
  selfGain('While you do not command a completed mission, this personnel gains one level of every skill he already has.', {
    span: 'attemptingMission',
    skills: ['Anthropology', 'Archaeology', 'Diplomacy', 'Honor', 'Law', 'Science'],
    table: { count: 'completedMissions', max: 0 },
  }),
  selfGain('While you command fewer than two completed missions, this personnel is attributes +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    table: { count: 'completedMissions', max: 1 },
  }),
]);
