// The verb return of the shared interpreter (#2553), the effect's, on the move primitive to the hand: Rule of
// Acquisition #76's "Return a Rule to its owner's hand." The events in play the player picks (`ReturnInstruction`), each to its
// owner's hand, which in a practice game is the player's own. The cards placed on an event go to the discard pile, as
// every move of that event sends them (`tableReducer`). The record names the cards, and `returnedEventsOf`
// (`gameEvents.ts`) reads it back as the game event `returned`. A cost's return of the card itself is the cost step's
// (`costStepPaid`).

import { downloadTakes, type DownloadTest, type EventsInPlayOf } from '../../../../lib/effectSteps';
import type { CardInstance, TableState } from '../tableReducer';
import { personnelCandidateGroups } from '../personnelChoice';
import type { EffectStepRecord } from './record/entries';
import { cardName } from './record/entryFor';
import { moveCards } from './move';
import type { DestroyPick } from './toDiscardPile';
import { insteadKillCandidatesOf } from '../triggers';
import { withResolvingInProgress } from './effectInProgress';

/**
 * Returns the player's pick among the candidates to the hand, or null when the pick does not fit: exactly `count`
 * distinct candidates, or every candidate when fewer are in play, so none while none is ("you may take that action even
 * if it will have no effect", Glossary › actions › Effects, p. 15). A move the table refuses changes nothing.
 */
export function runReturn(
  table: TableState,
  of: Pick<EventsInPlayOf, 'exactly'>,
  pick: DestroyPick,
): { table: TableState; record: EffectStepRecord } | null {
  if (!Array.isArray(pick.ids)) return null;
  const ids = [...new Set(pick.ids as unknown[])];
  const wanted = Math.min(of.exactly ? of.exactly.count : 1, pick.candidates.length);
  if (ids.length !== pick.ids.length || ids.length !== wanted || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
  const picked = ids as string[];
  const moved = picked.length ? moveCards(table, picked, { to: 'hand' }) : table;
  if (!moved) return null;
  return { table: moved, record: { step: 'return', cards: picked.map((id) => cardName(table, id)) } };
}

/**
 * The personnel a return of `commandedPersonnel` may take (#2910, Willard Decker Recommended Replacement): each unstopped
 * personnel the player commands that passes `test`, of the away teams and the crews.
 */
export const returnPersonnelCandidates = (table: TableState, test: DownloadTest[]): CardInstance[] =>
  personnelCandidateGroups(table)
    .flatMap((g) => g.cards.map((c) => c.card))
    .filter((c) => downloadTakes({ test }, c.card));

/**
 * Returns to the hand each card of `ids` still in play (#2880, the selector `eventSubject`), with no pick: Phlox Damaged
 * Doctor's "return that personnel to his or her owner's hand": a personnel of an away team or a crew. With none there,
 * nothing moves.
 *
 * A played event still in the resolving zone (#2960, Sarin Charmer's "put that event in your hand instead of destroying
 * it") is marked to go to the hand when its resolve ends (`ResolvingInProgress.toHand`), in place of the discard pile,
 * so its text still resolves first, as Eleven of Eighteen's place on the bottom of the deck marks it (#2950).
 */
export function runReturnSelected(table: TableState, ids: readonly string[]): { table: TableState; record: EffectStepRecord } | null {
  const groups = table.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((sh) => sh.crew ?? [])]);
  const inPlay = ids.filter((id) => groups.some((c) => c.id === id));
  const resolving = ids.filter((id) => table.resolving.some((c) => c.id === id));
  const moved = inPlay.length ? moveCards(table, inPlay, { to: 'hand' }) : table;
  if (!moved) return null;
  const records = moved.effect?.resolving ?? [];
  const marked = resolving.length
    ? withResolvingInProgress(moved, [
        ...records.map((r) => (resolving.includes(r.id) ? { ...r, toHand: true as const } : r)),
        ...resolving.filter((id) => !records.some((r) => r.id === id)).map((id) => ({ id, steps: [], toHand: true as const })),
      ])
    : moved;
  return { table: marked, record: { step: 'return', cards: [...inPlay, ...resolving].map((id) => cardName(table, id)) } };
}

/**
 * Returns to the hand one personnel at random (#2784, the selector `randomPresent`, Rachel Garrett Displaced Captain):
 * the one at `roll`, a number from 0 to 1 the page rolled (`withShuffleOrders`), of the other unstopped personnel of the
 * player's in the away team or crew of `sourceId`, so undo, redo and a reload return the same one. With none, nothing
 * moves; null with some and no roll.
 */
export function runReturnRandom(
  table: TableState,
  sourceId: string | undefined,
  roll: unknown,
): { table: TableState; record: EffectStepRecord } | null {
  const candidates = insteadKillCandidatesOf(table, sourceId);
  if (!candidates.length) return { table, record: { step: 'return', cards: [], atRandom: true } };
  if (typeof roll !== 'number' || !(roll >= 0 && roll < 1)) return null;
  const id = candidates[Math.floor(roll * candidates.length)];
  const moved = moveCards(table, [id], { to: 'hand' });
  return moved ? { table: moved, record: { step: 'return', cards: [cardName(table, id)], atRandom: true } } : null;
}
