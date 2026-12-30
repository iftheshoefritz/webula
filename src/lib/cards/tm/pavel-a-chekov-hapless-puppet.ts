import { WHILE_COST } from '../missionAbilities';
import { defineCard } from '../model';
import { costRule } from '../costAbilities';
import { commandingTitledAt } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';

export default defineCard('Pavel A. Chekov Hapless Puppet', [
  costRule(
    'While you command {Khan Noonien Singh}, you may play this personnel at cost 1 at {Ceti Alpha V}.',
    withRows(
      { title: 'Pavel A. Chekov Hapless Puppet', label: 'Pavel A. Chekov', family: 'ownCost' },
      commandingTitledAt('Khan Noonien Singh', 'Ceti Alpha V', () => 1),
    ),
    WHILE_COST,
  ),
]);
