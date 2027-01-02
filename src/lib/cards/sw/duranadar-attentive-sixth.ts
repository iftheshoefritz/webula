import { defineCard } from '../model';
import { scoreOnCompletion } from '../../triggers/events/missionCompleted';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard("Duran'Adar Attentive Sixth", [
  scoreOnCompletion(
    'When this personnel uses a skill to complete an [AQ] mission, score 5 points. You may do this only once each turn.',
    'table',
    { cover: 'user', mission: { quadrant: 'a' } },
    5,
    { limit: ONCE_EACH_TURN },
  ),
]);
