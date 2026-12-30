import { defineCard } from '../model';
import { minusPerCommanded, commandedPersonnel } from '../../costModels/titles/commanded';
import { costAction } from '../costAbilities';
import { withRows } from '../../costModels/rows';

export default defineCard('Assimilator Rogue Borg Vessel', [
  costAction(
    'When you play this ship, it is cost -1 for each Borg you command (limit 5).',
    withRows(
      { title: 'Assimilator Rogue Borg Vessel', label: 'Assimilator', family: 'ownCost' },
      minusPerCommanded(commandedPersonnel({ species: 'borg' }), 'Borg', 5),
    ),
  ),
]);
