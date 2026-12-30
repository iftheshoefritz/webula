import { defineCard } from '../model';
import { aboardKlingonOutsideAlpha } from '../../costModels/titles/ownCostPlace';
import { costAction } from '../costAbilities';
import { withRows, own } from '../../costModels/rows';

export default defineCard("M'tokra", [
  costAction(
    'You may play this personnel aboard your [Kli] ship at a non-[AQ] mission at cost -1.',
    withRows({ title: "M'tokra", family: 'ownCost' }, own(aboardKlingonOutsideAlpha)),
  ),
]);
