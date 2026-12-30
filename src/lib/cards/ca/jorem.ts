import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { minusPerEvent } from '../../costModels/titles/commanded';
import { withRows } from '../../costModels/rows';

export default defineCard('Jorem', [
  costAction(
    'When you play this personnel, for each Assault event you command, he is cost -1.',
    withRows({ title: 'Jorem', family: 'ownCost' }, minusPerEvent('assault', 'Assault')),
  ),
]);
