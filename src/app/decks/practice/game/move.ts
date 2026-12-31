// The move primitive of the shared interpreter (#2266 › "The design", #2302): card ids to a place, through the table's
// own `move` and `flip`. It is internal to the interpreter: no card row names it, and no instruction kind is one. A verb
// (`exchange` first) is built on it.

import { findInstanceAnywhere, type MoveTarget, type TableState, tableReducer } from '../tableReducer';

/** Where the primitive puts the cards: a zone or a `MoveTarget`, the end of a pile, and the face, as it lands when absent. */
export interface MovePlace {
  to: MoveTarget;
  position?: 'top' | 'bottom';
  face?: 'up' | 'down';
}

/**
 * Moves each of `ids`, in order, to `place`, and turns it to `place.face`. Null when one of the moves does not happen
 * (the card is gone, or the reducer refuses it), so a failed move changes nothing: the caller keeps its table.
 */
export function moveCards(table: TableState, ids: readonly string[], place: MovePlace): TableState | null {
  let next = table;
  for (const id of ids) {
    const moved = tableReducer(next, { type: 'move', id, to: place.to, ...(place.position ? { position: place.position } : {}) });
    if (moved === next) return null;
    const face = findInstanceAnywhere(moved, id)?.instance.face;
    next = place.face && face !== undefined && face !== place.face ? tableReducer(moved, { type: 'flip', id }) : moved;
  }
  return next;
}
