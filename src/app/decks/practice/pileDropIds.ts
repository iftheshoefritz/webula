// The drop ids of the piles of the practice table (#603, #607, #743): the discard pile, and the top and
// bottom halves of the dilemma pile and the draw deck. The piles (`PracticePiles.tsx`) register them,
// and the drag handlers of `PracticeTable.tsx` read them.



export const DISCARD_DROPPABLE_ID = 'discard';

// The dilemma pile's two drop targets (#607): a drop on the top half puts the card first in
// `dilemmaPile` (drawn next); a drop on the bottom half puts it last, matching the pile's older,
// single-droppable behaviour. Both ids follow the kebab-case pattern `missionHalfDropId`/
// `shipRowDropId` already use.
export const DILEMMA_PILE_TOP_DROPPABLE_ID = 'dilemma-pile-top';
export const DILEMMA_PILE_BOTTOM_DROPPABLE_ID = 'dilemma-pile-bottom';

// The draw deck's own two drop targets (#743), the same top/bottom split as the dilemma pile
// above: a drop on the top half puts the card first in `drawDeck` (drawn next), the bottom half
// puts it last. Unlike the dilemma pile, the draw deck accepts every card type, not only one.
export const DRAW_PILE_TOP_DROPPABLE_ID = 'draw-pile-top';
export const DRAW_PILE_BOTTOM_DROPPABLE_ID = 'draw-pile-bottom';

export function dilemmaPileHalfFromDropId(id: string): 'top' | 'bottom' | null {
  if (id === DILEMMA_PILE_TOP_DROPPABLE_ID) return 'top';
  if (id === DILEMMA_PILE_BOTTOM_DROPPABLE_ID) return 'bottom';
  return null;
}

export function drawPileHalfFromDropId(id: string): 'top' | 'bottom' | null {
  if (id === DRAW_PILE_TOP_DROPPABLE_ID) return 'top';
  if (id === DRAW_PILE_BOTTOM_DROPPABLE_ID) return 'bottom';
  return null;
}
