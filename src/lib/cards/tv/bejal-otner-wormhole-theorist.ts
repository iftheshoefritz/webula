import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';
import { scoreOnCompletion } from '../../triggers/events/missionCompleted';

export default defineCard('Bejal Otner Wormhole Theorist', [
  scoreOnCompletion(
    'When this personnel uses a skill to complete a [GQ] mission, score 5 points. You may do this only once each turn.',
    'table',
    { cover: 'user', mission: { quadrant: 'g' } },
    5,
    { limit: ONCE_EACH_TURN },
  ),
]);
