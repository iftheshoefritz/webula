import { defineCard } from '../model';
import { requiresSkill } from '../../tableView';
import { scoreOnCompletion, atThatMission } from '../../triggers/events/missionCompleted';

export default defineCard('U.S.S. Enterprise-D Explorer', [
  scoreOnCompletion(
    'When you complete a space mission requiring Diplomacy, if this ship is at that mission, score 10 points.',
    'table',
    { mission: { type: 's', where: (m) => requiresSkill(m, 'diplomacy') }, where: atThatMission },
    10,
  ),
]);
