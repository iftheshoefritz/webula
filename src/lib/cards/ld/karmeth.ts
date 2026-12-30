import { defineCard } from '../model';
import { aboardKlingonOutsideAlpha } from '../../costModels/titles/ownCostPlace';
import { costAction } from '../costAbilities';
import { withRows, own } from '../../costModels/rows';

export default defineCard("Kar'meth", [
  costAction(
    'You may play this personnel aboard your [Kli] ship at a non-[AQ] mission at cost -1.',
    withRows({ title: "Kar'meth", family: 'ownCost' }, own(aboardKlingonOutsideAlpha)),
  ),
]);
