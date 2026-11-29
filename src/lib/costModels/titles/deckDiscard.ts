// The helpers of the cost models of the ships whose play discards the top of the player's own draw deck (#1744). The table holds the draw
// deck in every game, so the play does the discard itself, as Ptol's reveal does in a bot game (#1738).
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

/** The cards both ships discard from the top of the draw deck. */
export const DISCARDS = 3;

export const cardsText = (n: number): string => `${n} ${n === 1 ? 'card' : 'cards'}`;
