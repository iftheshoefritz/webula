import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayChoice } from '../../costModels/titles/handAndDiscard';

export default defineCard('Woteln', [
  // "When you play this personnel, you may choose a personnel in an opponent's discard pile they do not
  // command to make this personnel cost -2." The table models no opponent's discard pile.
  costAction(
    "When you play this personnel, you may choose a personnel in an opponent's discard pile they do not command to make this personnel cost -2.",
    {
      family: 'ownCost',
      playCost: mayChoice(
        2,
        'Choose a personnel in the opponent’s discard pile',
        'you may choose a personnel in an opponent’s discard pile',
      ),
    },
  ),
]);
