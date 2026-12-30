import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { minusPerCommanded, commandedPersonnel } from '../../costModels/titles/commanded';
import { withRows } from '../../costModels/rows';

export default defineCard('Acclimation Drone', [
  costAction(
    'When you play this personnel, for each personnel you command but do not own, this personnel is cost -1.',
    withRows(
      { title: 'Acclimation Drone', family: 'ownCost' },
      minusPerCommanded(commandedPersonnel({ where: (p) => !!p.notOwned }), 'personnel you command but do not own'),
    ),
  ),
]);
