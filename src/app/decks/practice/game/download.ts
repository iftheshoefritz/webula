// The verb download (#2357, 7b1 of #2297) into the hand and onto the draw deck, on the move primitive. Play and Draw
// Cards › Important Game Terms (p. 9): "Download: When a card allows you to download a card, you may search your deck
// for that card and put that card into play (or, if stated, into your hand). Then shuffle your deck." The cards go from
// the draw deck into the hand in pick order. One onto the top of the draw deck (#1811) waits in the hand while its stage
// shuffles, then goes on top (`downloadOntoDrawDeck`), so the shuffle leaves it there. The record keeps the shape the
// kind wrote (`runStage`): `download` with the cards, and `placed: 'on top of the draw deck'` for the top, and
// `downloadedEventsOf` (`gameEvents.ts`) reads the event `downloaded` back from it. The other destinations, the copy of
// a commanded personnel and a download with `play` stay in `runStage` until 7b2 (#2358).

import { type TableState } from '../tableReducer';
import { moveCards } from './move';

/** The record's `placed` of a download onto the top of the draw deck, which the log prints. */
export const ON_TOP_OF_THE_DRAW_DECK = 'on top of the draw deck';

/**
 * Downloads `ids` of the draw deck into the hand, in order, through the move primitive. Null when a move does not happen,
 * so a refused download changes nothing.
 */
export function downloadIntoHand(table: TableState, ids: readonly string[]): TableState | null {
  if (!ids.every((id) => table.drawDeck.some((c) => c.id === id))) return null;
  return moveCards(table, ids, { to: 'hand' });
}

/** The card a download to the top of the draw deck held in the hand, onto the top after its stage's shuffle. */
export function downloadOntoDrawDeck(table: TableState, id: string): TableState | null {
  return moveCards(table, [id], { to: 'drawDeck', position: 'top' });
}
