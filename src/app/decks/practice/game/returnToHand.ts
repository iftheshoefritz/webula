// The verb return of the shared interpreter (#2553), the effect's, on the move primitive to the hand: Rule of
// Acquisition #76's "Return a Rule to its owner's hand." The events in play the player picks (`ReturnStep`), each to its
// owner's hand, which in a practice game is the player's own. The cards placed on an event go to the discard pile, as
// every move of that event sends them (`tableReducer`). The record names the cards, and `returnedEventsOf`
// (`gameEvents.ts`) reads it back as the game event `returned`. A cost's return of the card itself is the cost step's
// (`costStepPaid`).

import type { ReturnStep } from '../../../../lib/effectSteps';
import type { TableState } from '../tableReducer';
import type { EffectStepRecord } from './record/entries';
import { cardName } from './record/entryFor';
import { moveCards } from './move';
import type { DestroyPick } from './toDiscardPile';

/**
 * Returns the player's pick among the candidates to the hand, or null when the pick does not fit: exactly `count`
 * distinct candidates, or every candidate when fewer are in play, so none while none is ("you may take that action even
 * if it will have no effect", Glossary › actions › Effects, p. 15). A move the table refuses changes nothing.
 */
export function runReturn(table: TableState, step: ReturnStep, pick: DestroyPick): { table: TableState; record: EffectStepRecord } | null {
  if (!Array.isArray(pick.ids)) return null;
  const ids = [...new Set(pick.ids as unknown[])];
  const wanted = Math.min(step.of.exactly ? step.of.exactly.count : 1, pick.candidates.length);
  if (ids.length !== pick.ids.length || ids.length !== wanted || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
  const picked = ids as string[];
  const moved = picked.length ? moveCards(table, picked, { to: 'hand' }) : table;
  if (!moved) return null;
  return { table: moved, record: { step: 'return', cards: picked.map((id) => cardName(table, id)) } };
}
