import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Pavel A. Chekov Young Navigator', [
  costAction(
    "You may play this personnel at cost +1 to return a [TOS] personnel you command to his or her owner's hand.",
    mayCostModel(1, 'Return a [TOS] personnel'),
  ),
]);
