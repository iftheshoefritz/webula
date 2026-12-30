import { defineCard } from '../model';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard('Lwaxana Troi Extravagant Ambassador', [
  costAction(
    'When you play this personnel, if you command three [Fed] personnel, she is cost -5.',
    withRows(
      { title: 'Lwaxana Troi Extravagant Ambassador', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ affiliation: 'federation' }), '[Fed] personnel', { min: 3 }), 5),
    ),
  ),
]);
