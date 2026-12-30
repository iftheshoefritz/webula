import { defineCard } from '../model';
import { WHILE_COST } from '../missionAbilities';
import { costRule } from '../costAbilities';
import { discardCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Errol', [
  costRule(
    'While this personnel is in your discard pile, you may play him from your discard pile at cost +1.',
    discardCostModel(1),
    WHILE_COST,
  ),
]);
