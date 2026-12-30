import { defineCard } from '../model';
import { minusPerCommanded, commandedPersonnel } from '../../costModels/titles/commanded';
import { costAction } from '../costAbilities';
import { withRows } from '../../costModels/rows';

export default defineCard('Jadzia Dax Elder', [
  costAction(
    'When you play this personnel, for each Vedek you command, she is cost -1.',
    withRows(
      { title: 'Jadzia Dax Elder', label: 'Jadzia Dax', family: 'ownCost' },
      minusPerCommanded(commandedPersonnel({ keyword: 'vedek' }), 'Vedek'),
    ),
  ),
]);
