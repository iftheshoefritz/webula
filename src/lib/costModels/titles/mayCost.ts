import { CostModel } from '../model';
import { MINUS } from './common';

// The helpers of the cost models of the cards that may be played at a changed cost for an effect (#1698): "You may play this personnel
// (ship) at cost +N to …", and "… at cost −N to ignore his (her, its) next ability". A "may": the
// printed cost, and the choice at the changed cost whatever the table holds, since the player knows
// whether they want the effect. And the cards a play from the discard pile costs more, which only the
// discard pile allows.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

const signed = (delta: number): string => (delta < 0 ? `${MINUS}${-delta}` : `+${delta}`);

/** The model of "You may play this … at cost `delta` to `effect`", less its title: a card definition stamps it. */
export const mayCostModel = (delta: number, effect: string): Omit<CostModel, 'title'> => ({
  family: 'ownCost',
  playCost: (play) => ({
    cost: play.printed,
    reason: `you may play it at cost ${signed(delta)}`,
    choice: { label: `${effect}: ${signed(delta)}`, cost: play.printed + delta },
  }),
});

/** "While this personnel is in your discard pile, you may play him from your discard pile at cost +`delta`." */
export const discardCostModel = (delta: number): Omit<CostModel, 'title'> => ({
  family: 'ownCost',
  discardPlayCost: (play) => ({ cost: play.printed + delta, reason: 'played from your discard pile' }),
});
