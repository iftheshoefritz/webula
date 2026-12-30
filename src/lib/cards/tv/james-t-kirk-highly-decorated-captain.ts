import { defineCard } from '../model';
import { downloadSteps } from '../../playModels/rows';
import { boughtByCost } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('James T. Kirk Highly-Decorated Captain', [
  costAction('You may play this personnel at cost +3 to download two cards.', mayCostModel(3, 'Download two cards')),
  boughtByCost('Those cards must be [TOS], Assault, Maneuver, Pursuit, or Temporal cards.', {
    steps: downloadSteps(2, 'up to two [TOS], Assault, Maneuver, Pursuit, or Temporal cards', [
      { icons: ['[tos]'] },
      { keywords: ['assault'] },
      { keywords: ['maneuver'] },
      { keywords: ['pursuit'] },
      { keywords: ['temporal'] },
    ]),
    text: 'You may download two [TOS], Assault, Maneuver, Pursuit, or Temporal cards.',
  }),
]);
