import { defineCard } from '../model';
import { MINUS } from '../../costModels/titles/common';
import { costAction } from '../costAbilities';
import { withRows, nextPlay } from '../../costModels/rows';
import { personnelWith } from '../../costModels/titles/nextOfKind';

export default defineCard('Leonard H. McCoy Experienced Advisor', [
  // A "may": the printed cost and the choice. The ability the choice ignores is the discount, so a taken choice
  // leaves none (`pendingDiscountsOf`). The registry holds one cost model per title, so the one ability quotes both
  // clauses: the choice's row and the discount's `nextPlay` row (#2904).
  costAction(
    'You may play this personnel at cost -2 to ignore his next ability. When you play this personnel, the next [TOS] personnel you play this turn is cost -3.',
    withRows(
      {
        title: 'Leonard H. McCoy Experienced Advisor',
        label: 'McCoy',
        family: 'pendingDiscount',
        playCost: (play) => ({
          cost: play.printed,
          reason: 'you may ignore his next ability',
          choice: { label: `Ignore his next ability: ${MINUS}2`, cost: play.printed - 2 },
        }),
      },
      nextPlay({
        label: 'next [TOS] personnel',
        amount: 3,
        applies: (play) => personnelWith(play, '[tos]'),
      }),
    ),
  ),
]);
