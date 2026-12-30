import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { withRows, nextPlay } from '../../costModels/rows';
import { personnelWith } from '../../costModels/titles/nextOfKind';

export default defineCard('Shelley', [
  costAction(
    'When you play this personnel, the next [AU][TNG] or [Pa][TNG] personnel you play this turn is cost -3.',
    withRows(
      { title: 'Shelley', family: 'pendingDiscount' },
      nextPlay({
        label: 'next [AU][TNG] or [Pa][TNG] personnel',
        amount: 3,
        applies: (play) => personnelWith(play, '[au]', '[tng]') || personnelWith(play, '[pa]', '[tng]'),
      }),
    ),
  ),
]);
