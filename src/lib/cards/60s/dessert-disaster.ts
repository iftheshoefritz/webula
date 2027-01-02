import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { replacePickRow, noStaffingIcon, stfIcon } from '../../triggers/events/dilemmaRevealed';
import { triggered } from '../actionAbilities';

// Dessert Disaster's swap: a picked personnel with no staffing icon, for an unpicked [Stf] personnel present.
const DESSERT_DISASTER = replacePickRow({ replaced: noStaffingIcon, replacement: stfIcon });

export default defineCard('Dessert Disaster', [
  // An interrupt, with no cost: the revealed card's button (`replacePick`) moves it to the discard pile.
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When your personnel who does not have a staffing icon is randomly selected by a dilemma, you may replace him or her with one of your [Stf] personnel present.',
      'hand',
      { kind: 'dilemmaRevealed', where: DESSERT_DISASTER.where },
      DESSERT_DISASTER.steps,
      { may: true },
    ),
  ),
]);
