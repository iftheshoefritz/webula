// The helpers that more than one card of Ph uses. A helper of one card is in that card's file.

import { tableCondition } from '../../playModels/rows';
import { completedMissions } from '../../tableView';

// Organ Harvesting's and Culling Raid's part of "If you win" done by hand (#2654).
export const TO_YOUR_BRIG_BY_HAND =
  "randomly select an opponent's personnel involved, then one additional personnel for each of the loser's completed missions, to be placed in your brig";

export const COMMANDS_COMPLETED = tableCondition(completedMissions({ text: 'you command a completed mission' }));

export const VIDIIAN_SHIP = 'This ship is Range -1 and Weapons +1 for each completed mission you command.';
