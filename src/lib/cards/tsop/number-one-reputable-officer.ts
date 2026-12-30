import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Number One Reputable Officer', [
  costAction(
    "You may play this personnel at cost +2 to choose up to three of your personnel in your opponents' brigs and place them at your headquarters mission.",
    mayCostModel(2, 'Free three from brigs'),
  ),
]);
