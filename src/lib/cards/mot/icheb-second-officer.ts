import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { withRows, nextPlay } from '../../costModels/rows';

export default defineCard('Icheb Second Officer', [
  // "When you play this personnel, the next Temporal event you play this turn is cost -2." Temporal is a
  // keyword.
  costAction(
    'When you play this personnel, the next Temporal event you play this turn is cost -2.',
    withRows(
      { title: 'Icheb Second Officer', label: 'Icheb', family: 'pendingDiscount' },
      nextPlay({
        label: 'next Temporal event',
        amount: 2,
        applies: (play) => play.type === 'event' && !!play.keywords?.includes('temporal'),
      }),
    ),
  ),
]);
