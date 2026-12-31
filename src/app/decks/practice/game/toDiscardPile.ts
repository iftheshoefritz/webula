// The move primitive to the discard pile (#2329), which the verbs destroy, discard and kill share; each verb is the game
// half of its kind (`game/instructions/destroy.ts`, `discard.ts`, `kill.ts`, #3222) and writes its own records.
// Rulebook v4, Play and Draw Cards › Important Game Terms (p. 9): "**Discard**, **Destroy**, and **Kill**: These words
// refer to placing a card in its owner's discard pile. Discard means that the card comes from a player's hand or deck.
// Destroy and Kill mean that the card comes from in play." Each verb reads its selector (`DestroyOf`, `DiscardOf`,
// `KillOf`) and moves the cards it gives; no card row names the move.

import { type CardInstance, type TableAction, tableReducer, type TableState } from '../tableReducer';

/** The moves of the cards `ids` to the discard pile, in order: the table actions of `toDiscardPile`. */
const discardPileMoves = (ids: readonly string[]): TableAction[] => ids.map((id) => ({ type: 'move', id, to: 'discard' }));

/** Moves the cards `ids` to the discard pile, in order (the move primitive); none changes nothing. */
export const toDiscardPile = (table: TableState, ids: readonly string[]): TableState => discardPileMoves(ids).reduce(tableReducer, table);

/** The player's pick of a destroy whose selector waits for one (`destroyNeedsNoPick`): the ids sent, and the cards it may take. */
export interface DestroyPick {
  ids: unknown;
  candidates: CardInstance[];
}

/**
 * The moves of a kill of the personnel `ids` (#1909, #2347, Ba'ku Planet's `picked`), each to the discard pile, in the
 * order picked: the kill's runner for a completion, whose batch dispatches them after `setMissionCompleted`, so the
 * completion and its kills are one log entry, which names the killed (`effect.killed`) and gives `killed`.
 */
export const killMoves = (ids: readonly string[]): TableAction[] => discardPileMoves(ids);
