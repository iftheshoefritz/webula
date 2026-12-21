// The helpers of the triggers of the start of the player's turn (#1904): "At the start of your turn, you may
// download …". The rows are in the card definitions (`src/lib/cards/`, #1999).

import type { GameEvent, GameEventOf } from '../model';

/** "A card that has a cost of 4 or more", as a download or a discard tests it. */
export const COST_4_OR_MORE = [{ costAtLeast: 4 }];

/**
 * "At the start of your first turn" (#2149), an `event.where` of a `turnStarted` row: the event of Draw 7, which
 * carries `first`. The player of the solo table always takes turn 1 (`anyOpponentHasHadTurn` in `tableView.ts`).
 */
export const firstTurn = (event: GameEventOf<'turnStarted'>): boolean => event.first === true;

/** "At the start of each Execute Orders segment" (#2483): the `segmentStarted` event of the orders segment. */
export const executeOrdersStarts = (event: GameEvent): boolean => event.kind === 'segmentStarted' && event.segment === 'orders';
