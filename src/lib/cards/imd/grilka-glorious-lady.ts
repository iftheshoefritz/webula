import { defineCard } from '../model';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard('Grilka Glorious Lady', [
  costAction(
    'When you play this personnel, if you command an Honor personnel, she is cost -1.',
    withRows(
      { title: 'Grilka Glorious Lady', label: 'Grilka', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ skill: 'honor' }), 'an Honor personnel'), 1),
    ),
  ),
]);
