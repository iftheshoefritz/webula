import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Laurence T. Stone Portmaster', [
  costAction(
    "You may play this personnel at cost +3 to place up to three of your [TOS] personnel who have a cost of 1 or less on the bottom of their owner's decks.",
    mayCostModel(3, 'Place three personnel'),
  ),
]);
