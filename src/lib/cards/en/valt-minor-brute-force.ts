import { scoreOnComplete } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Valt Minor Brute Force', [
  scoreOnComplete(
    'Valt Minor',
    'When you complete this mission, if each of your personnel here is a [Kli] personnel, score 5 points.',
    { kind: 'hereAll', icon: '[kli]' },
    5,
  ),
]);
