import { defineCard } from '../model';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard('Keevan', [
  // "When you play this equipment, if you command a Ferengi Engineer personnel, it is cost -1."
  costAction(
    'When you play this equipment, if you command a Ferengi Engineer personnel, it is cost &ndash;1.',
    withRows(
      { title: 'Keevan', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ species: 'ferengi', skill: 'engineer' }), 'a Ferengi Engineer personnel'), 1),
    ),
  ),
]);
