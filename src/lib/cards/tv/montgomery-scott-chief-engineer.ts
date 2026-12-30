import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Montgomery Scott Chief Engineer', [
  costAction(
    'You may play this personnel at cost +1 to place any number of cards from your hand on the bottom of your deck in any order and draw an equal number of cards.',
    mayCostModel(1, 'Replace cards in hand'),
  ),
]);
