import { WHILE_COST } from '../missionAbilities';
import { defineCard } from '../model';
import { costRule } from '../costAbilities';
import { discardCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Daniels Timeline Protector', [
  costRule(
    'While this personnel is in your discard pile, you may play him from your discard pile at cost +2.',
    discardCostModel(2),
    WHILE_COST,
  ),
]);
