import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { drawPerStaffedShipHere } from '../../effectSteps';
import { defineCard } from '../model';

// (#2857) A row of the mission at the start of the player's turn, as A Sight for Sore Eyes' is of the core: "may", one
// card for each ship the player commands on this mission's ship row that is staffed (`staffedShipsHere`): "All the
// icons in the ship's staffing requirements can be found among your unstopped personnel aboard that ship" and "You
// have your unstopped personnel of the ship's affiliation aboard that ship" (Execute Orders › Move Ships, p. 10). The
// opponent's turn is not on the solo table (#2242): the player's half only.
export default defineCard("Sherman's Planet Agricultural Assessment", [
  triggered(
    { turn: 'start' },
    triggerRow(
      "At the start of each player's turn, that player may draw a card for each staffed ship they command here.",
      'mission',
      { kind: 'turnStarted' },
      [drawPerStaffedShipHere()],
      { may: true },
    ),
  ),
]);
