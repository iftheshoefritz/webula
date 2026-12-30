import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { minusPerEvent } from '../../costModels/titles/commanded';
import { withRows } from '../../costModels/rows';

export default defineCard('Mullen', [
  costAction(
    'When you play this personnel, for each Maneuver event you command, he is cost -1.',
    withRows({ title: 'Mullen', family: 'ownCost' }, minusPerEvent('maneuver', 'Maneuver')),
  ),
]);
