import { defineCard } from '../model';
import { minusPerCommanded, commandedPersonnel } from '../../costModels/titles/commanded';
import { costAction } from '../costAbilities';
import { withRows } from '../../costModels/rows';

export default defineCard('Seska Pragmatic Agent', [
  costAction(
    'When you play this personnel, she is cost -1 for each Treachery personnel you command.',
    withRows(
      { title: 'Seska Pragmatic Agent', label: 'Seska', family: 'ownCost' },
      minusPerCommanded(commandedPersonnel({ skill: 'treachery' }), 'Treachery personnel'),
    ),
  ),
]);
