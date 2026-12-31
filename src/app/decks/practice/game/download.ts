// The verb download (#2357, #2358, 7b of #2297), on the move primitive. Play and Draw Cards › Important Game Terms
// (p. 9): "Download: This word allows you to look through your deck for the specified card, reveal that card to all
// players so they can verify that the correct card was downloaded, place it in your hand, and shuffle the remaining
// cards in your deck." The cards go from the draw deck into the hand in pick order. One onto the top of the draw deck (#1811) waits in the hand while its stage shuffles, then goes on top
// (`downloadOntoDrawDeck`), so the shuffle leaves it there. The copy of a commanded personnel (#1746) goes into the hand
// too; a mission's spend puts its card into the away team of that mission (#2098, `downloadIntoAwayTeam`); a place
// destination goes through `placeDownloaded` (`placeTo.ts`); one aboard a ship (`downloadAboard`) boards its crew, and a
// download with `play` (#1811) dispatches the table's charged `move` instead, because it is a play, and the entry's
// move gives `played`; a download to any other place is not one: Glossary › play and place (p. 18), "When you "place" a
// card somewhere in play … you have not "played" that card." The record keeps the shape the kind wrote (`runStage`):
// `download` with the cards, and `placed`, `copyOf` or `discarded` as before, and `downloadedEventsOf` (`gameEvents.ts`)
// reads the event `downloaded` back from it.

import { type CardInstance, type TableAction, type TableState, tableReducer } from '../tableReducer';
import { moveCards } from './move';
import type { EffectStepRecord } from './record/entries';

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

/** The words of a download record's `placeEach` for a card an `each` route took into the hand (#2538). */
export const INTO_THE_HAND = 'into the hand';

/** The record's `placed` of a download back into the draw deck (#2603, One-Upsmanship), before its stage's shuffle. */
export const BACK_INTO_THE_DRAW_DECK = 'back into the draw deck';

/** The record's `placed` of a download into the away team of a mission's spend (#2098), which the log prints. */
export const INTO_ITS_AWAY_TEAM = 'into its away team';

/** Downloads `ids` of the draw deck into the away team of the mission at `slot`, in order, through the move primitive. */
export function downloadIntoAwayTeam(table: TableState, ids: readonly string[], slot: number): TableState | null {
  if (!ids.every((id) => table.drawDeck.some((c) => c.id === id))) return null;
  return moveCards(table, ids, { to: { zone: 'missionPile', missionIndex: slot, pile: 'awayTeam' } });
}

/**
 * Downloads `id` of the draw deck aboard the ship `shipId`: through the move primitive, or, for a download with `play`
 * (#1811), the charged `move` of the play, which the table dispatches as a play from the draw deck. Null when the card
 * does not board.
 */
export function downloadAboard(
  table: TableState,
  id: string,
  shipId: string,
  play?: Extract<TableAction, { type: 'move' }>,
): TableState | null {
  if (!table.drawDeck.some((c) => c.id === id)) return null;
  if (!play) return moveCards(table, [id], { to: { zone: 'crew', shipId } });
  if (play.id !== id || typeof play.to !== 'object' || play.to.zone !== 'crew' || play.to.shipId !== shipId) return null;
  const boarded = tableReducer(table, play);
  return boarded === table ? null : boarded;
}

/**
 * The ship the last download of `records` placed on a ship row (#2823, the record's `shipId`), still on the table, or
 * undefined: "download a ship, place it here, and name an affiliation. That ship becomes that affiliation."
 */
export function downloadedShipOf(table: TableState, records: readonly EffectStepRecord[]): CardInstance | undefined {
  const id = records.flatMap((r) => (r.step === 'download' && 'shipId' in r && typeof r.shipId === 'string' ? [r.shipId] : [])).at(-1);
  return id === undefined ? undefined : table.missions.flatMap((m) => m.ships).find((sh) => sh.id === id);
}
