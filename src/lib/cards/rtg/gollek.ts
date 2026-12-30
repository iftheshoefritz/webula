import { defineCard } from '../model';
import { MINUS } from '../../costModels/titles/common';
import { costAction } from '../costAbilities';
import { ifChosen } from '../../costModels/titles/opponentCost';

export default defineCard('Gollek', [
  // "When you play this personnel, she is cost -1 for each opponent that has an event in his or her
  // discard pile." The table has one opponent.
  costAction('When you play this personnel, she is cost -1 for each opponent that has an event in his or her discard pile.', {
    family: 'ownCost',
    playCost: ifChosen(1, 'Event in the opponent’s discard pile', `${MINUS}1 if the opponent has an event in their discard pile`),
  }),
]);
