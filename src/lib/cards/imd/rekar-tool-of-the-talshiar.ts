import { defineCard } from '../model';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard("Rekar Tool of the Tal'Shiar", [
  costAction(
    'When you play this personnel, if you command an Intelligence personnel, he is cost -1.',
    withRows(
      { title: "Rekar Tool of the Tal'Shiar", label: 'Rekar', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ skill: 'intelligence' }), 'an Intelligence personnel'), 1),
    ),
  ),
]);
