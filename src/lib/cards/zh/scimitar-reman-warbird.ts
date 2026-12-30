import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { forEachHere } from '../../costModels/titles/ownCostPlace';
import { withRows, own } from '../../costModels/rows';

export default defineCard('Scimitar Reman Warbird', [
  costAction(
    'When you play this ship, it is cost -1 for each Reman at this mission.',
    withRows(
      { title: 'Scimitar Reman Warbird', label: 'Scimitar', family: 'ownCost' },
      own(
        forEachHere(
          (p) => p.species.includes('reman'),
          (n) => (n === 1 ? '1 Reman' : `${n} Remans`),
        ),
      ),
    ),
  ),
]);
