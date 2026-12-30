import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { discardEquipmentOrEventCost } from '../../costModels/titles/ownCost';

export default defineCard('Goran', [
  // "When you play this personnel, you may discard an equipment or event card from hand to make this
  // personnel cost -2." A "may": the printed cost, and the choice while the hand holds such a card.
  costAction('When you play this personnel, you may discard an equipment or event card from hand to make this personnel cost -2.', {
    family: 'ownCost',
    playCost: discardEquipmentOrEventCost,
  }),
]);
