import { defineCard } from '../model';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard('Deyos Ruthless Administrator', [
  costAction(
    'When you play this personnel, if you command a Vorta, this personnel is cost -1.',
    withRows(
      { title: 'Deyos Ruthless Administrator', label: 'Deyos', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ species: 'vorta' }), 'a Vorta'), 1),
    ),
  ),
]);
