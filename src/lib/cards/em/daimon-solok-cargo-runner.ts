import { score } from '../../effectSteps';
import { defineCard } from '../model';
import { tableCondition, threeFerengi } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('DaiMon Solok Cargo Runner', [
  // "When you play this personnel, if you command three [Fer] personnel, score 5 points."
  whenPlayed('When you play this personnel, if you command three [Fer] personnel, score 5 points.', {
    steps: [score(5)],
    condition: tableCondition(threeFerengi),
    text: 'Score 5 points.',
  }),
]);
