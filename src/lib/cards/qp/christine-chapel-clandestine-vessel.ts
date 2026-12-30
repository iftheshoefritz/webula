import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Christine Chapel Clandestine Vessel', [
  costAction(
    'You may play this personnel at cost +2 to make her gain all skills on a [TOS] personnel at this mission until the end of this turn.',
    mayCostModel(2, 'Gain skills'),
  ),
]);
