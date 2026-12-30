import { scoreOnComplete } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Lapideas System Geological Survey', [
  scoreOnComplete(
    'Lapideas System',
    'When you complete this mission, if your personnel completing it have 2 Acquisition or 2 Geology, score 5 points.',
    {
      kind: 'involvedSkills',
      anyOf: [
        { skill: 'acquisition', count: 2 },
        { skill: 'geology', count: 2 },
      ],
    },
    5,
  ),
]);
