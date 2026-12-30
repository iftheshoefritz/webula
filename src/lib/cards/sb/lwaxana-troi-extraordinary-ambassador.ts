import { defineCard } from '../model';
import { minusPerCommanded, commandedPersonnel } from '../../costModels/titles/commanded';
import { costAction } from '../costAbilities';
import { withRows } from '../../costModels/rows';

export default defineCard('Lwaxana Troi Extraordinary Ambassador', [
  costAction(
    'When you play this personnel, she is cost -1 for each non-[Fed] personnel you command.',
    withRows(
      { title: 'Lwaxana Troi Extraordinary Ambassador', family: 'ownCost' },
      minusPerCommanded(commandedPersonnel({ where: (p) => p.affiliation !== 'federation' }), 'non-[Fed] personnel'),
    ),
  ),
]);
