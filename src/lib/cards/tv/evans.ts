import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Evans', [
  costAction(
    'You may play this personnel at cost +2 to download {Final Cry} or a [TOS] Security personnel.',
    mayCostModel(2, 'Download a card'),
  ),
]);
