import { examineReplace } from '../../effectSteps';
import { defineCard } from '../model';
import { boughtByCost } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Hikaru Sulu Senior Helmsman', [
  costAction(
    'You may play this personnel at cost +1 to examine the top two cards of your deck and the bottom two cards of your deck.',
    mayCostModel(1, 'Examine your deck'),
  ),
  boughtByCost('Then place those cards on the top of your deck in any order.', {
    steps: [{ ...examineReplace(2, 'topOrdered'), andBottom: 2 }],
    text: 'Examine the top two cards of your deck and the bottom two cards of your deck. Then place those cards on the top of your deck in any order.',
  }),
]);
