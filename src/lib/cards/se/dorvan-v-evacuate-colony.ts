import { noComplete } from '../missionAbilities';
import { defineCard } from '../model';

// "You cannot complete this mission if …" (#2825): the attempt refuses the completion while the condition holds.
export default defineCard('Dorvan V Evacuate Colony', [
  noComplete('Dorvan V', 'You cannot complete this mission if your [Maq] personnel is on this planet.', {
    kind: 'awayTeamAny',
    icon: '[maq]',
  }),
]);
