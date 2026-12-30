import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { plusTwoPerPlanet } from '../../costModels/titles/missionCount';

export default defineCard('Mitchell', [
  costAction('When you play this personnel, he is cost +2 for each planet mission you command.', plusTwoPerPlanet('Mitchell', 'Mitchell')),
]);
