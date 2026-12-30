import { defineCard } from '../model';
import { MINUS } from '../../costModels/titles/common';
import { costAction } from '../costAbilities';
import { ifChosen } from '../../costModels/titles/opponentCost';

export default defineCard('Change of Venue', [
  costAction('When you play this event, if you have a lower score than each of your opponents, it is cost -4.', {
    family: 'ownCost',
    playCost: ifChosen(4, 'Your score is lower', `${MINUS}4 if your score is lower than the opponent’s`),
  }),
]);
