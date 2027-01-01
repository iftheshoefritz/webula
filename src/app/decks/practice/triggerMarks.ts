// Which trigger offers are also marked on their cards (#3279). Every offer of the response window shows in the stack
// of trigger offers (#3137, `TriggerOffers.tsx`), and its Pass declines every optional one (`triggersPassState`). The
// mark on a card, the amber border and the lightning icon of `TableCardUseBadge` (#3258), is a shortcut to the same
// offer: a Use there dispatches what the stack's Use does, and a Use, Skip or Pass in either place clears both, as
// both read the window from the log. It shows on a card in sight that is the source of an offer, whatever the event,
// mandatory or optional. No card is marked for:
//
// - a response of a card in the hand, which already rings blue as playable (`handPlayable.ts`). A hand card is marked
//   only for a start-of-turn offer (Levin at the start of the first turn);
// - one of the bot's deck, of a rule or of a delayed row, which has no card of the player's to show it on;
// - one of a card out of sight: aboard a ship, in an away team, beneath a mission.
//
// It is a display rule alone: no game action reads it.

import type { TableState } from './tableReducer';
import type { TriggerOffer } from './triggers';

const inCore = (table: TableState, id: string): boolean =>
  table.core.some((c) => c.id === id) ||
  table.missions.some((slot) => slot.mission?.id === id || slot.ships.some((ship) => ship.id === id));

export const markableOnItsCard = (table: TableState, offer: TriggerOffer): boolean => {
  if (offer.row.source === 'botDeck' || offer.target.rule || offer.row.afterAbility || !offer.source) return false;
  const id = offer.source.id;
  if (table.hand.some((c) => c.id === id)) return offer.event.kind === 'turnStarted';
  return inCore(table, id);
};
