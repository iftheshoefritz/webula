import { commandsEvents } from '../../tableView';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard('Gowron Celebrated Leader', [
  costAction(
    'When you play this personnel, if you command three events, he is cost -1.',
    withRows({ title: 'Gowron Celebrated Leader', label: 'Gowron', family: 'ownCost' }, ownWhen(commandsEvents({ min: 3 }), 1)),
  ),
]);
