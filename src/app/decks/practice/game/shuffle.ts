// The verb shuffle (#2356, 7a4 of #2297): the draw deck, or the dilemma pile, in the order the action carries, which
// `withShuffleOrders` rolls before the dispatch, so the reducer calls no random function. Setting Up the Game (p. 6):
// "Shuffle your dilemma pile and place it off to your left. Shuffle your deck and place it off to your right." With
// `withHand` the hand joins the draw deck first through the move primitive (`moveCards`), each card to the bottom, so
// the deck reads as before the shuffle as it did when the kind joined the arrays itself. The record keeps the shape
// the kind wrote (`runStage`): a `shuffle` with `hand`, the count of the hand, or the tail `shuffled` or
// `dilemmaPileShuffled`, and `shuffledEventsOf` (`gameEvents.ts`) reads the event `shuffled` back from it.

import type { ShuffleInstruction } from '../../../../lib/effectSteps';
import { type TableState, tableReducer } from '../tableReducer';
import { moveCards } from './move';

/**
 * Runs a shuffle instruction on `table` with the roll `order`: the hand into the draw deck first with `withHand`, then the
 * pile. Null where it is refused: the hand holds a card of the type `unlessHandHolds` (#2175, Briori Sector's "If you
 * do not reveal an interrupt"), or a move of a hand card the table refuses. `hand` is the count of the hand that joined.
 */
export function runShuffle(
  table: TableState,
  step: ShuffleInstruction,
  order: readonly string[] | undefined,
): { table: TableState; hand?: number } | null {
  if (step.unlessHandHolds && table.hand.some((c) => String(c.card?.type ?? '').toLowerCase() === step.unlessHandHolds)) return null;
  const joined = step.withHand
    ? moveCards(
        table,
        table.hand.map((c) => c.id),
        { to: 'drawDeck', position: 'bottom' },
      )
    : table;
  if (!joined) return null;
  const shuffled = tableReducer(joined, { type: 'shuffle', location: step.pile ?? 'drawDeck', ...(order ? { order: [...order] } : {}) });
  return { table: shuffled, ...(step.withHand ? { hand: table.hand.length } : {}) };
}
