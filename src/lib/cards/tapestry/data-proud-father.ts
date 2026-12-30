import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { withRows, nextPlay } from '../../costModels/rows';

export default defineCard('Data Proud Father', [
  // "When you play this personnel, the next Android you play this turn is cost -2." Android is a species,
  // "Android/Borg" too.
  costAction(
    'When you play this personnel, the next Android you play this turn is cost -2.',
    withRows(
      { title: 'Data Proud Father', label: 'Data', family: 'pendingDiscount' },
      nextPlay({
        label: 'next Android',
        amount: 2,
        applies: (play) => !!play.species?.includes('android'),
      }),
    ),
  ),
]);
