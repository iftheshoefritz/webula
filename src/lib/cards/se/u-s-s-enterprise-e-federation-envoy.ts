import { defineCard } from '../model';
import { scoreOnCompletion, atThatMission } from '../../triggers/events/missionCompleted';

export default defineCard('U.S.S. Enterprise-E Federation Envoy', [
  scoreOnCompletion(
    'When you complete a [Fed] planet mission, if this ship is at that mission, score 5 points.',
    'table',
    { mission: { type: 'p', where: (m) => m.icons.includes('[fed]') }, where: atThatMission },
    5,
  ),
]);
