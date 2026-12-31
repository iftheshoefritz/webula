// The move primitive of the verb remove from the game (#2297), on the move primitive to the discard pile. Glossary ›
// remove from the game (p. 19): "When game text instructs you to remove a card from the game, do not place it in any
// discard pile. Instead, separate it from all other cards in the game." The table keeps such a card in the discard pile,
// flagged `removedFromGame`, as the `'remove'` op of a Resolve does; a move out of the discard pile clears the flag. The
// verb itself, which reads its selector (`RemoveOf`), is the game half `instructions/removeFromGame.ts` (#3223).

import { tableReducer, type TableState } from '../tableReducer';
import { moveCards } from './move';

/**
 * Removes the cards `ids` from the game, in order: each to the discard pile (the move primitive), then flagged. Null when
 * one of the moves does not happen, so a failed removal changes nothing. Shared with the bot's dilemmas placed on the
 * table (`placedTurnEnd.ts`).
 */
export function removeFromGame(table: TableState, ids: readonly string[]): TableState | null {
  const moved = moveCards(table, ids, { to: 'discard' });
  if (!moved || !ids.length) return moved;
  return tableReducer(moved, { type: 'setRemovedFromGame', ids: [...ids], removedFromGame: true });
}
