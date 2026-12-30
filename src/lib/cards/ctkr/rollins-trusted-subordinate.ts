import { defineCard } from '../model';
import { MINUS } from '../../costModels/titles/common';
import { costRule } from '../costAbilities';
import { forEachChosen } from '../../costModels/titles/opponentCost';

export default defineCard('Rollins Trusted Subordinate', [
  // "When you play this personnel, your opponent may draw up to three cards. This personnel is cost -1
  // for each card drawn this way."
  costRule('This personnel is cost -1 for each card drawn this way.', {
    label: 'Rollins',
    family: 'ownCost',
    playCost: forEachChosen(1, 3, 'Cards the opponent drew', `${MINUS}1 for each card the opponent draws, up to three`),
  }),
]);
