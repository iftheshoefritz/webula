import { defineCard } from '../model';
import { groupAttemptGain } from '../modifierAbilities';

export default defineCard('Leonard H. McCoy Remarkable Man', [
  // (#2966) "While this personnel is attempting a mission" is the span of the attempt (Glossary › attempting missions,
  // p. 16), and his personnel present are his attempting group, he too ("Other Important Rules" › Present, p. 13).
  groupAttemptGain(
    'While this personnel is attempting a mission, if you have completed no missions, each of your personnel present is attributes +2.',
    {
      span: 'attemptingMission',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      table: { count: 'completedMissions', max: 0 },
      to: {},
    },
  ),
]);
