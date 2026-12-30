import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { score } from '../../effectSteps';

export default defineCard('Kira Taban Husband and Father', [
  // "When you play this personnel, if you have a lower score than each of your opponents, score 5 points."
  whenPlayed('When you play this personnel, if you have a lower score than each of your opponents, score 5 points.', {
    steps: [score(5)],
    condition: { kind: 'unchecked', needs: "needs the opponent's score", text: 'you have a lower score than each of your opponents' },
    text: 'Score 5 points.',
  }),
]);
