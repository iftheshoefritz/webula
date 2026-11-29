import { ModelCost } from '../model';
import { MINUS } from './common';

// The helpers of the cost models of the cards whose cost depends on the opponent, or on cards the table does not see (#1695). The table
// models no opponent, and the draws and the reveal these texts name come after the play. Alliance Galor's
// discard reads the player's own draw deck, so it lives in `deckDiscard.ts` (#1744).
// So each gives the printed cost and a choice, and never guesses: a count where the text counts, one
// choice where it does not. Ptol in a bot game is the exception (#1738): the bot's dilemma pile is on
// the table, so the play reveals its top four and counts them.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

/** The cards Ptol reveals from the top of the opponent's dilemma pile (#1738). */
export const PTOL_REVEALS = 4;

/** "Cost −`step` for each <what>": the printed cost, and the count of `label`, at most `max`. */
export const forEachChosen =
  (step: number, max: number, label: string, reason: string) =>
  (play: { printed: number }): ModelCost => ({
    cost: play.printed,
    reason,
    choice: { label, step, max },
  });

/** "If <what>, cost −`off`": the printed cost, and the choice of −`off`. */
export const ifChosen =
  (off: number, label: string, reason: string) =>
  (play: { printed: number }): ModelCost => ({
    cost: play.printed,
    reason,
    choice: { label: `${label}: ${MINUS}${off}`, cost: play.printed - off },
  });
