import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { withRows, nextPlay } from '../../costModels/rows';
import { personnelWith } from '../../costModels/titles/nextOfKind';

export default defineCard('Elizabeth Lense Valedictorian', [
  costAction(
    'When you play this personnel, the next [Baj][DS9] personnel you play this turn is cost -2.',
    withRows(
      { title: 'Elizabeth Lense Valedictorian', label: 'Elizabeth Lense', family: 'pendingDiscount' },
      nextPlay({
        label: 'next [Baj][DS9] personnel',
        amount: 2,
        applies: (play) => personnelWith(play, '[ds9]') && !!play.affiliation?.includes('bajoran'),
      }),
    ),
  ),
]);
