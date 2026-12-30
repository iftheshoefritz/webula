import { WHILE_COST } from '../missionAbilities';
import { defineCard } from '../model';
import { costRule } from '../costAbilities';
import { commandingTitledAt } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';
import { KHAN, CETI_ALPHA_V } from './shared';

export default defineCard('Marla McGivers Superior Woman', [
  costRule(
    'While you command {Khan Noonien Singh}, you may play this personnel at cost -1 to {Ceti Alpha V}.',
    withRows(
      { title: 'Marla McGivers Superior Woman', label: 'Marla McGivers', family: 'ownCost' },
      commandingTitledAt(KHAN, CETI_ALPHA_V, (printed) => printed - 1),
    ),
    WHILE_COST,
  ),
]);
