import { defineCard } from '../model';
import { atThisMission } from '../../costModels/titles/ownCostPlace';
import { costAction } from '../costAbilities';
import { withRows, own } from '../../costModels/rows';

export default defineCard('Ari', [
  costAction(
    "When you play this personnel, if you have a Gul or Legate at this mission, this personnel's cost -1.",
    withRows(
      { title: 'Ari', family: 'ownCost' },
      own(({ play, facts }) =>
        atThisMission(play, facts).some((p) => p.keywords.includes('gul') || p.keywords.includes('legate'))
          ? { cost: play.printed - 1, reason: 'a Gul or Legate at this mission' }
          : null,
      ),
    ),
  ),
]);
