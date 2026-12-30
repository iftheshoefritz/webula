import { noComplete } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Aramis VI Search and Rescue', [
  noComplete('Aramis VI', 'You cannot complete this mission if your [Maq] personnel is on this planet.', {
    kind: 'awayTeamAny',
    icon: '[maq]',
  }),
]);
