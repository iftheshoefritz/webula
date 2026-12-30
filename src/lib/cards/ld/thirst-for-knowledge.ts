import { defineCard } from '../model';
import { coreAttemptGain } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { ownModel, perMission, isSpace, plural } from '../../costModels/titles/missionCount';

export default defineCard('Thirst for Knowledge', [
  // (#2565) "Plays in your core." A continuous effect on each attempting personnel: "(When/While) . . . is attempting
  // a mission" … until the end of the mission attempt (5.a) (Glossary › attempting missions, p. 16). "If you command a
  // completed space mission" is a completed space mission of the player's (`completedMissions`, missiontype s).
  coreAttemptGain(
    'While your personnel are attempting a space mission worth 35 or fewer points, if you command a completed space mission, they are attributes +1.',
    {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      mission: { missiontype: 's', maxPoints: 35 },
      table: { count: 'completedMissions', missiontype: 's', min: 1 },
    },
  ),
  costAction(
    'When you play this event, it is cost -1 for each space mission you command.',
    ownModel(
      'Thirst for Knowledge',
      undefined,
      perMission(-1, isSpace, (n) => `you command ${plural(n, 'space mission', 'space missions')}`),
    ),
  ),
]);
