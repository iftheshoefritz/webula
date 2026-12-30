import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { removeDamage } from '../../effectSteps';
import { thisMissionComplete } from '../../tableView';
import { damagedShipHere } from '../../triggers/titles/turnEnd';
import { defineCard } from '../model';

export default defineCard('Tellarite Cargo Lane Automated Repair Station', [
  // A mission row at the end of the turn (#2188): its slot is "this mission" and "here"; the pick is any Damage card
  // on a ship on its ship row, which goes where the Damage rule sends it (Other Important Rules › Damage, p. 14).
  triggered(
    { turn: 'end' },
    triggerRow(
      'At the end of your turn, if this mission is complete, you may remove a Damage card from one of your ships here.',
      'mission',
      { kind: 'turnEnding', where: damagedShipHere },
      [removeDamage('yourShipsHere')],
      { may: true, condition: thisMissionComplete() },
    ),
  ),
]);
