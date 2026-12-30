import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { minusPerEvent } from '../../costModels/titles/commanded';
import { withRows } from '../../costModels/rows';

export default defineCard('Nerot', [
  costAction(
    'When you play this personnel, for each Punishment event you command, he is cost -1.',
    withRows({ title: 'Nerot', family: 'ownCost' }, minusPerEvent('punishment', 'Punishment')),
  ),
]);
