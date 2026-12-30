import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Mark Piper', [
  costAction(
    "You may play this personnel at cost +2 to take a [TOS] personnel from your discard pile and place him or her on the bottom of his or her owner's deck.",
    mayCostModel(2, 'Return a [TOS] personnel'),
  ),
]);
