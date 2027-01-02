import { defineCard } from '../model';
import { scoreOnCompletion } from '../../triggers/events/missionCompleted';
import { ONCE_EACH_TURN } from '../../useLimit';

// (#2264) "Uses a skill to complete a mission": he is a user of the completion's cover (`cover: 'user'`), which the
// completion then asks the player for. The score is mandatory.
export default defineCard('Kassem Stern Operative', [
  scoreOnCompletion(
    'When this personnel uses a skill to complete a non-[Rom] mission, score 5 points. You may do this only once each turn.',
    'table',
    { cover: 'user', mission: { where: (m) => !m.icons.includes('[rom]') } },
    5,
    { limit: ONCE_EACH_TURN },
  ),
]);
