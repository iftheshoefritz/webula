import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { twoPaKlingons } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';

export default defineCard('Mara Science Officer', [
  // "When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2." (#1737)
  costAction(
    'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -2.',
    withRows({ title: 'Mara Science Officer', label: 'Mara', family: 'ownCost' }, twoPaKlingons(2)),
  ),
]);
