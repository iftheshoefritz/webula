import { defineCard } from '../model';
import { aboardKlingonOutsideAlpha } from '../../costModels/titles/ownCostPlace';
import { costAction } from '../costAbilities';
import { withRows, own } from '../../costModels/rows';

export default defineCard('Kamok', [
  // "You may play this personnel aboard your [Kli] ship at a non-[AQ] mission at cost -1." The table
  // applies it wherever the play lands aboard such a ship.
  costAction(
    'You may play this personnel aboard your [Kli] ship at a non-[AQ] mission at cost -1.',
    withRows({ title: 'Kamok', family: 'ownCost' }, own(aboardKlingonOutsideAlpha)),
  ),
]);
