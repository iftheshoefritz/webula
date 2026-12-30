import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Nagata', [
  costAction(
    'You may play this personnel at cost +1 to draw three cards for each headquarters mission the opponent on your left commands, then place three cards from hand on the bottom of your deck.',
    mayCostModel(1, 'Draw cards'),
  ),
]);
