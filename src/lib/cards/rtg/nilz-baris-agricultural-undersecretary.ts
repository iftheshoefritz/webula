import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Nilz Baris Agricultural Undersecretary', [
  costAction(
    'You may play this personnel at cost +3 to remove an event (or dilemma) on your non-headquarters mission from the game.',
    mayCostModel(3, 'Remove an event'),
  ),
]);
