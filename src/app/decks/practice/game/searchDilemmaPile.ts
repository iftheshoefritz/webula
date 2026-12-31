// The search of the dilemma pile (#2152, #2664): one dilemma of the pile chosen, the rest shuffled in the order the action
// carries, the chosen one on the pile's top or, Machinations' "Place the chosen dilemma on the top of your dilemma stack.",
// at the front of the dilemma stack. Machinations' "costs no more than the number of dilemmas you removed" reads the
// drawn dilemmas an earlier stage of the effect removed from the game, from its records. The Temporal Thieves (#2911)
// bound the cost by a fixed number, "costs 3 or more" or "3 or less".

import type { SearchDilemmaPileInstruction } from '../../../../lib/effectSteps';
import { type CardInstance, tableReducer, type TableState } from '../tableReducer';
import { moveCards } from './move';
import type { EffectStepRecord } from './record/entries';
import { cardName } from './record/entryFor';

/** The drawn dilemmas the effect's records so far removed from the game (#2657, the `drawn` removals). */
export function removedDrawnDilemmasOf(records: readonly (EffectStepRecord | null | undefined)[]): number {
  return records.reduce(
    (n, s) => (s && !('skipped' in s) && s.step === 'remove' && 'fromDiscard' in s && s.drawn ? n + s.fromDiscard.length : n),
    0,
  );
}

/**
 * The dilemmas of the pile the search may choose: each of them, or with `costAtMost` only those that cost no more, and
 * with `costAtLeast` (#2911, the Temporal Thieves) only those that cost no less.
 */
export function searchDilemmaCandidates(
  table: TableState,
  step: SearchDilemmaPileInstruction,
  records: readonly (EffectStepRecord | null | undefined)[],
): CardInstance[] {
  if (step.costAtMost === undefined && step.costAtLeast === undefined) return table.dilemmaPile;
  const most = step.costAtMost === 'removedDilemmas' ? removedDrawnDilemmasOf(records) : (step.costAtMost ?? Infinity);
  const least = step.costAtLeast ?? -Infinity;
  return table.dilemmaPile.filter((c) => {
    const cost = Number(c.card.cost) || 0;
    return cost >= least && cost <= most;
  });
}

/**
 * Runs the search with the player's pick `ids`: null for a pick that is no candidate, or for no pick while one qualifies.
 * With no candidate the pile is shuffled all the same.
 */
export function runSearchDilemmaPile(
  table: TableState,
  step: SearchDilemmaPileInstruction,
  ids: readonly string[],
  order: string[] | undefined,
  records: readonly (EffectStepRecord | null | undefined)[],
): { table: TableState; record: EffectStepRecord } | null {
  const candidates = searchDilemmaCandidates(table, step, records);
  const chosen = ids.length === 1 ? candidates.find((c) => c.id === ids[0]) : undefined;
  if (candidates.length ? !chosen : ids.length) return null;
  const rest = order?.filter((id) => id !== chosen?.id);
  const toStack = step.to === 'dilemmaStackTop';
  // To the stack, the chosen dilemma leaves first, and the rest are shuffled in the order the action carries.
  let next: TableState | null = chosen && toStack ? moveCards(table, [chosen.id], { to: 'dilemmaStack', position: 'top' }) : table;
  if (!next) return null;
  next = tableReducer(next, {
    type: 'shuffle',
    location: 'dilemmaPile',
    ...(rest ? { order: chosen && !toStack ? [chosen.id, ...rest] : rest } : {}),
  });
  if (chosen && !toStack && next.dilemmaPile[0]?.id !== chosen.id) {
    const pile = next.dilemmaPile.filter((c) => c.id !== chosen.id);
    next = { ...next, dilemmaPile: [next.dilemmaPile.find((c) => c.id === chosen.id)!, ...pile] };
  }
  return {
    table: next,
    record: {
      step: 'searchDilemmas',
      ...(chosen ? { card: cardName(table, chosen.id) } : {}),
      ...(toStack ? { toStack: true as const } : {}),
    },
  };
}
