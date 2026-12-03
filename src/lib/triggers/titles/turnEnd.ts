// The helpers of the triggers of the end of the player's turn (#2188): "At the end of your turn, …". The rows are in
// the card definitions (`src/lib/cards/`, #1999).

import { isDamageCard } from '../../effectSteps';
import type { GameEventOf, TriggerContext } from '../model';

/**
 * "Remove a Damage card from one of your ships here" (#2188), an `event.where` of a mission row: a ship on the ship row
 * of the source's slot has a Damage card (`isDamageCard`) placed on it, so the row offers only a removal it can make.
 */
export const damagedShipHere = (_event: unknown, context: TriggerContext): boolean =>
  !!context.sourceSlot?.ships.some((ship) => ship.placedOn.some((c) => isDamageCard(c.row)));

/**
 * "At the end of your first turn" (#2189), an `event.where` of a `turnEnding` row: the end of turn 1. The player of the
 * solo table always takes turn 1, as `firstTurn` reads it at the start of the turn (#2149).
 */
export const firstTurnEnding = (event: GameEventOf<'turnEnding'>): boolean => event.turn === 1;
