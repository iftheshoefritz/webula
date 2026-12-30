import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { twoPaKlingons } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';

export default defineCard("Ro'suv", [
  costAction(
    'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -1.',
    withRows({ title: "Ro'suv", family: 'ownCost' }, twoPaKlingons(1)),
  ),
]);
