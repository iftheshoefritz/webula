import { defineCard } from '../model';
import { downloadSteps } from '../../playModels/rows';
import { boughtByCost } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('James T. Kirk Dubious Duplicate', [
  costAction('You may play this personnel at cost +3 to download two cards.', mayCostModel(3, 'Download two cards')),
  boughtByCost('Those cards must be Android, non-Artifact equipment, Infiltration, or Punishment cards.', {
    steps: downloadSteps(2, 'up to two Android, non-Artifact equipment, Infiltration, or Punishment cards', [
      { species: ['android'] },
      { types: ['equipment'], notKeywords: ['artifact'] },
      { keywords: ['infiltration'] },
      { keywords: ['punishment'] },
    ]),
    text: 'You may download two Android, non-Artifact equipment, Infiltration, or Punishment cards.',
  }),
]);
