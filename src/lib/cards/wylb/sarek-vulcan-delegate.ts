import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Sarek Vulcan Delegate', [
  costAction(
    'You may play this personnel at cost +1 to draw a card for each mission you command that is worth 40 or more points.',
    mayCostModel(1, 'Draw cards'),
  ),
]);
