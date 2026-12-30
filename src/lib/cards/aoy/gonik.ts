import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayChoice } from '../../costModels/titles/handAndDiscard';

export default defineCard('Gonik', [
  costAction('When you play this personnel, you may choose an opponent to draw a card to make him cost -1.', {
    family: 'ownCost',
    playCost: mayChoice(1, 'Opponent draws a card', 'you may have an opponent draw a card'),
  }),
]);
