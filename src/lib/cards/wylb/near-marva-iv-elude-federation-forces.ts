import { scoreOnComplete } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Near Marva IV Elude Federation Forces', [
  scoreOnComplete(
    'Near Marva IV',
    'When you complete this mission, if you command four [Maq] personnel here, score 10 points.',
    { kind: 'hereAtLeast', icon: '[maq]', count: 4 },
    10,
  ),
]);
