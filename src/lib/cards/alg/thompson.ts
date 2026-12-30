import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayChoice } from '../../costModels/titles/handAndDiscard';

export default defineCard('Thompson', [
  // "When you play this personnel, you may lose 5 points to make his cost -3." Only while the score is
  // at least 5, since a score never goes below 0. The player lowers the score with the score counter.
  costAction('When you play this personnel, you may lose 5 points to make his cost -3.', {
    family: 'ownCost',
    playCost: (play, facts) => ((facts.score ?? 0) >= 5 ? mayChoice(3, 'Lose 5 points', 'you may lose 5 points')(play) : null),
  }),
]);
