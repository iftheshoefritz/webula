// The helpers of the triggers of the start of the player's turn (#1904): "At the start of your turn, you may
// download …". The rows are in the card definitions (`src/lib/cards/`, #1999).

/** "A card that has a cost of 4 or more", as a download or a discard tests it. */
export const COST_4_OR_MORE = [{ costAtLeast: 4 }];
