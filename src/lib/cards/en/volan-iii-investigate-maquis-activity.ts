import { noComplete, scoreOnComplete } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Volan III Investigate Maquis Activity', [
  noComplete('Volan III', 'You cannot complete this mission if your [Maq] personnel is on this planet.', {
    kind: 'awayTeamAny',
    icon: '[maq]',
  }),
  scoreOnComplete(
    'Volan III',
    'When you complete this mission, if you have completed no other missions, score 5 points.',
    { kind: 'noOtherCompleted' },
    5,
  ),
]);
