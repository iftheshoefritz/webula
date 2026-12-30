import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Karl Jaeger', [
  costAction(
    "You may play this personnel at cost +2 to examine and remove four cards in a player's discard pile from the game.",
    mayCostModel(2, 'Remove four cards'),
  ),
]);
