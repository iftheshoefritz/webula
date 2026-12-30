import { defineCard } from '../model';
import { MINUS } from '../../costModels/titles/common';
import { costRule } from '../costAbilities';
import { forEachChosen } from '../../costModels/titles/opponentCost';

export default defineCard('Aaron Conor Born Leader', [
  // "When you play this personnel, choose an opponent. For each headquarters mission he or she commands,
  // this personnel is cost -1."
  costRule('For each headquarters mission he or she commands, this personnel is cost -1.', {
    label: 'Aaron Conor',
    family: 'ownCost',
    playCost: forEachChosen(1, 5, 'Headquarters of the opponent', `${MINUS}1 for each headquarters mission the opponent commands`),
  }),
]);
