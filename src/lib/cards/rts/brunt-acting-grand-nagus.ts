import { score } from '../../effectSteps';
import { missions } from '../../tableView';
import { defineCard } from '../model';
import { threeFerengi } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { completedMissionModel } from '../../costModels/titles/completedMission';
import { costAction } from '../costAbilities';

export default defineCard('Brunt Acting Grand Nagus', [
  // "When you play this personnel, if you command a mission worth 40 or more points and three [Fer] personnel,
  // score 5 points." His cost clause is a cost model (`completedMission.ts`).
  whenPlayed(
    'When you play this personnel, if you have completed a mission requiring Acquisition or Treachery, he is cost -4. When you play this personnel, if you command a mission worth 40 or more points and three [Fer] personnel, score 5 points.',
    {
      steps: [score(5)],
      condition: {
        kind: 'table',
        holds: (r) => missions(r, { where: (m) => m.type !== '' && m.points >= 40 }).length > 0 && threeFerengi.holds(r),
        text: () => 'you command a mission worth 40 or more points and three [Fer] personnel',
      },
      text: 'Score 5 points.',
    },
  ),
  costAction(
    'When you play this personnel, if you have completed a mission requiring Acquisition or Treachery, he is cost -4.',
    completedMissionModel('Brunt Acting Grand Nagus', 'Brunt', 'Acquisition', 'Treachery'),
  ),
]);
