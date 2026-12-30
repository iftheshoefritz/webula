import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { staffedShipAtThisMission } from '../../tableView';
import { draw } from '../../effectSteps';
import { defineCard } from '../model';

export default defineCard('Soltok IV Transport "Medical Supplies"', [
  // The row reads its own slot (#2149): a staffed [Maq] ship on this mission's ship row.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of each of your turns, if your staffed [Maq] ship is at this mission, you may draw a card.',
      'mission',
      { kind: 'turnStarted' },
      [draw(1)],
      { may: true, condition: staffedShipAtThisMission('maq', '[Maq]') },
    ),
  ),
]);
