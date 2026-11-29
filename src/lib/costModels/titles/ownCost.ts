import { CostFacts, CostPlay, ModelCost } from '../model';
import { MINUS } from './common';

// The helpers of the cost models of the cards that change their own cost (#1654).
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

/**
 * "You may discard an equipment or event card from hand to make this personnel cost -2": the printed
 * cost, and the choice while the hand holds such a card other than the one played (Goran, Kes, #1700).
 */
export const discardEquipmentOrEventCost = (play: CostPlay, facts: CostFacts): ModelCost | null =>
  facts.hand.some((c) => c.id !== play.id && (c.type === 'equipment' || c.type === 'event'))
    ? {
        cost: play.printed,
        reason: 'you may discard an equipment or event',
        choice: { label: `Discard a card: ${MINUS}2`, cost: play.printed - 2 },
      }
    : null;
