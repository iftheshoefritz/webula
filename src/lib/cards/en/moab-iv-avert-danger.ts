import { scoreOnComplete } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Moab IV Avert Danger', [
  scoreOnComplete(
    'Moab IV',
    'When you complete this mission, if your personnel completing it have 2 Physics or 2 Science, score 5 points.',
    {
      kind: 'involvedSkills',
      anyOf: [
        { skill: 'physics', count: 2 },
        { skill: 'science', count: 2 },
      ],
    },
    5,
  ),
]);
