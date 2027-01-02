import { chooseOne, score, losePoints } from '../../effectSteps';
import { onThisCompleted } from '../../triggers/events/missionCompleted';
import { defineCard } from '../model';

export default defineCard('Torga IV Strained Negotiations', [
  // (#2822) "Each player": the opponent's half is not reachable on the solo table (#2242, #1758).
  onThisCompleted('When your personnel complete this mission, choose one: each player scores 5 points; or each player loses 5 points.', [
    chooseOne({ text: 'score 5 points', steps: [score(5)] }, { text: 'lose 5 points', steps: [losePoints(5)] }),
  ]),
]);
