import { defineCard } from '../model';
import { scoreOnCompletion } from '../../triggers/events/missionCompleted';
import { ONCE_EACH_TURN } from '../../useLimit';

// (#2942) As Duran'Adar's, at a mission with the [Baj] icon.
export default defineCard('Kira Nerys Pious Major', [
  scoreOnCompletion(
    'When this personnel uses a skill to complete a [Baj] mission, score 5 points. You may do this only once each turn.',
    'table',
    { cover: 'user', mission: { where: (m) => m.icons.includes('[baj]') } },
    5,
    { limit: ONCE_EACH_TURN },
  ),
]);
