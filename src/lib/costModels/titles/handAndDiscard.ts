import { CostChange } from '../../modifiers/model';
import { CostPlay, ModelCost } from '../model';
import { MINUS } from './common';

// The helpers of the cost models of the cards whose cost reads the discard pile or the hand, or a "may" the player decides (#1700). None
// moves a card or changes the score: the player discards, loses points or lets the opponent act by hand.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

/** "For each event in your discard pile, he is cost -1." */
export const forEachEventInDiscard: CostChange = ({ play, facts }) => {
  const n = (facts.discard ?? []).filter((c) => c.type === 'event').length;
  return n > 0 ? { cost: play.printed - n, reason: `${n} event${n === 1 ? '' : 's'} in your discard pile` } : null;
};

/** A "may" that the table cannot check: the printed cost, and the choice of −`off`. */
export const mayChoice =
  (off: number, label: string, reason: string) =>
  (play: CostPlay): ModelCost => ({
    cost: play.printed,
    reason,
    choice: { label: `${label}: ${MINUS}${off}`, cost: play.printed - off },
  });
