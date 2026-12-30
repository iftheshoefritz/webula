import { defineCard } from '../model';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard('Tasha Yar Requesting a Transfer', [
  // "When you play this personnel, if you command a [Pa] card, she is cost -1." An unstopped personnel or a ship
  // with the icon (#1749).
  costAction(
    'When you play this personnel, if you command a [Pa] card, she is cost -1.',
    withRows(
      { title: 'Tasha Yar Requesting a Transfer', label: 'Tasha Yar', family: 'ownCost' },
      ownWhen(commands([commandedPersonnel({ icon: '[pa]' }), { of: 'ships', icon: '[pa]' }], 'a [Pa] card'), 1),
    ),
  ),
]);
