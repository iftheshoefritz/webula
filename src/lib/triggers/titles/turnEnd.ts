// The helpers of the triggers of the end of the player's turn (#2188): "At the end of your turn, …". The rows are in
// the card definitions (`src/lib/cards/`, #1999).

import { isDamageCard } from '../../effectSteps';
import type { TriggerContext } from '../model';

/**
 * "Remove a Damage card from one of your ships here" (#2188), an `event.where` of a mission row: a ship on the ship row
 * of the source's slot has a Damage card (`isDamageCard`) placed on it, so the row offers only a removal it can make.
 */
export const damagedShipHere = (_event: unknown, context: TriggerContext): boolean =>
  !!context.sourceSlot?.ships.some((ship) => ship.placedOn.some((c) => isDamageCard(c.row)));
