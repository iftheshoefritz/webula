import { scoreOnComplete } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Ilari Oust Warlord', [
  scoreOnComplete(
    'Ilari',
    'When you complete this mission, if each of your personnel here is of the same affiliation, score 5 points.',
    { kind: 'hereOneAffiliation' },
    5,
  ),
]);
