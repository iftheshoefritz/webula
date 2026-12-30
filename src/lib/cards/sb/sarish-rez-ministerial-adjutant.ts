import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { withRows, nextPlay } from '../../costModels/rows';

export default defineCard('Sarish Rez Ministerial Adjutant', [
  // "When you play this personnel, the next [Fed][DS9] personnel you play this turn is cost -2." The
  // table checks the next play's Affiliation and Icons; the turn ends the discount.
  costAction(
    'When you play this personnel, the next [Fed][DS9] personnel you play this turn is cost -2.',
    withRows(
      { title: 'Sarish Rez Ministerial Adjutant', label: 'Sarish Rez', family: 'pendingDiscount' },
      nextPlay({
        label: 'next [Fed][DS9] personnel',
        amount: 2,
        applies: (play) => play.type === 'personnel' && !!play.affiliation?.includes('federation') && !!play.icons?.includes('[ds9]'),
      }),
    ),
  ),
]);
