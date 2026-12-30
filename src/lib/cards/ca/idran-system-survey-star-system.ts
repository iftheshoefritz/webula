import { scoreOnComplete } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Idran System Survey Star System', [
  scoreOnComplete(
    'Idran System',
    'When you complete this mission, if your personnel completing it have Acquisition, Diplomacy, or Treachery, score 5 points.',
    {
      kind: 'involvedSkills',
      anyOf: [
        { skill: 'acquisition', count: 1 },
        { skill: 'diplomacy', count: 1 },
        { skill: 'treachery', count: 1 },
      ],
    },
    5,
  ),
]);
