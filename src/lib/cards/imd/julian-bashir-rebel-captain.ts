import { defineCard } from '../model';
import { MINUS } from '../../costModels/titles/common';
import { costRule } from '../costAbilities';
import { forEachChosen } from '../../costModels/titles/opponentCost';

export default defineCard('Julian Bashir Rebel Captain', [
  // "When you play this personnel, choose an opponent. For each headquarters mission he or she commands,
  // this personnel is cost -3."
  costRule('For each headquarters mission he or she commands, this personnel is cost -3.', {
    label: 'Julian Bashir',
    family: 'ownCost',
    playCost: forEachChosen(3, 5, 'Headquarters of the opponent', `${MINUS}3 for each headquarters mission the opponent commands`),
  }),
]);
