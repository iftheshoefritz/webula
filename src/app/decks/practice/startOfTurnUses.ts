// Where an optional start-of-turn offer shows (#3115): as the "Use" badge of its card (`TableCardUseBadge`), not in
// the stack of trigger offers (#3137, `TriggerOffers.tsx`). "When your turn begins, you may complete any actions that
// happen 'at the start of each of your turns.' … You may perform them in any order." (Rulebook v4, Turn Sequence,
// p. 8): the player takes the ones they want, and the next action ends the rest, so a badge asks for no Skip. Every
// other offer shows in that stack:
//
// - a mandatory one, which the player must see. While one stands, the window (`responseWindow.ts`) holds no optional
//   offer, so the badges come after it;
// - one of any other event ("about to", a dilemma, the end of the turn), which interrupts an action;
// - one of the bot's deck, of a rule or of a delayed row, which has no card of the player's to show it on;
// - one of a card out of sight: aboard a ship, in an away team, beneath a mission. A badge there would hide the offer.

import { responseOfRow } from '../../../lib/triggers';
import type { TableState } from './tableReducer';
import type { TriggerOffer } from './triggers';

const inSight = (table: TableState, id: string): boolean =>
  [...table.hand, ...table.core].some((c) => c.id === id) ||
  table.missions.some((slot) => slot.mission?.id === id || slot.ships.some((ship) => ship.id === id));

export const showsOnItsCard = (table: TableState, offer: TriggerOffer): boolean =>
  offer.event.kind === 'turnStarted' &&
  !responseOfRow(offer.row).mandatory &&
  offer.row.source !== 'botDeck' &&
  !offer.target.rule &&
  !offer.row.afterAbility &&
  !!offer.source &&
  inSight(table, offer.source.id);
