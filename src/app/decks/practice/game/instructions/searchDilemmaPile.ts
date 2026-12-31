// The game half of the instruction kind `searchDilemmaPile` (#3239, #3167): its run, its prompt, its roll, and its record
// with the record's check and log text. Its data half is `src/lib/instructions/searchDilemmaPile.ts`.
//
// The search of the dilemma pile (#2152, #2664): one dilemma of the pile chosen, the rest shuffled in the order the action
// carries, the chosen one on the pile's top or, Machinations' "Place the chosen dilemma on the top of your dilemma stack.",
// at the front of the dilemma stack. Machinations' "costs no more than the number of dilemmas you removed" reads the
// drawn dilemmas an earlier stage of the effect removed from the game, from its records. The Temporal Thieves (#2911)
// bound the cost by a fixed number, "costs 3 or more" or "3 or less".

import type { SearchDilemmaPileInstruction } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { type CardInstance, shuffledIds, tableReducer, type TableState } from '../../tableReducer';
import { moveCards } from '../move';
import type { EffectStepRecord } from '../record/entries';
import { cardName } from '../record/entryFor';
import { resolvingTopRecord } from '../effectInProgress';
import { recordsSoFar } from '../pending';
import type { EffectStepInput } from '../state';
import type { EffectStepAction, InstructionRunner, PromptContext, StageRun } from './stage';

// Not Easily Avoided (#2152): the dilemma chosen and put on top of the shuffled dilemma pile; none from an empty pile.
// With `toStack` (#2664, Machinations), the chosen dilemma went to the front of the dilemma stack.
export type SearchDilemmasRecord = { step: 'searchDilemmas'; card?: string; toStack?: true };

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
): { table: TableState; record: SearchDilemmasRecord } | null {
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

function runSearchDilemmaPileStage(step: SearchDilemmaPileInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  // Not Easily Avoided (#2152): one dilemma of the pile aside, the rest shuffled in the order the action carries,
  // then the chosen one on top; Machinations (#2664) of a cost read from the effect's records, to the dilemma stack.
  // An empty pile, or one with no dilemma that qualifies, takes no pick.
  const ran = runSearchDilemmaPile(
    stage.table,
    step,
    Array.isArray(input.ids) ? input.ids : [],
    input.order,
    recordsSoFar(stage.start, stage.subject),
  );
  if (!ran) return null;
  return { ...stage, table: ran.table, record: ran.record };
}

function searchDilemmaPilePrompt(
  step: SearchDilemmaPileInstruction,
  { table, send, played, pendingOrder, pendingTrigger }: PromptContext,
): ResolveStep {
  // Not Easily Avoided (#2152): a dilemma of the pile to its top, the rest shuffled. Machinations (#2664): only a
  // dilemma that costs no more than the drawn dilemmas the effect removed, to the front of the dilemma stack.
  const records = pendingOrder?.steps ?? pendingTrigger?.steps ?? played?.steps ?? resolvingTopRecord(table)?.steps ?? [];
  const choosable = searchDilemmaCandidates(table, step, records).map((c) => c.id);
  return {
    step: 'searchDilemmaPile',
    cards: table.dilemmaPile,
    ...(step.costAtMost !== undefined || step.costAtLeast !== undefined ? { choosable } : {}),
    ...(step.to === 'dilemmaStackTop' ? { toStack: true as const } : {}),
    onChoose: (id) => send({ ids: id ? [id] : [] }),
  };
}

// Not Easily Avoided's search (#2152) shuffles the dilemma pile less the chosen dilemma, which goes on top. The search
// leads its stage, so its roll comes first, and its order is the stage's: it ends the rolls (`rollEnds`).
function searchDilemmaPileRoll(
  _step: SearchDilemmaPileInstruction,
  table: TableState,
  action: EffectStepAction,
): EffectStepAction | undefined {
  if (action.order) return undefined;
  const chosen = Array.isArray(action.ids) ? action.ids : [];
  return { ...action, order: shuffledIds(table.dilemmaPile.filter((c) => !chosen.includes(c.id))) };
}

/** The game half of `searchDilemmaPile`. */
export const searchDilemmaPileRunner: InstructionRunner<SearchDilemmaPileInstruction, SearchDilemmasRecord> = {
  recordName: () => 'searchDilemmas',
  // It waits for the player's pick.
  leadsWithoutInput: () => false,
  run: runSearchDilemmaPileStage,
  prompt: searchDilemmaPilePrompt,
  roll: searchDilemmaPileRoll,
  rollEnds: () => true,
  records: {
    searchDilemmas: {
      isValid: (s) =>
        (s.card === undefined || (typeof s.card === 'string' && s.card !== '')) && (s.toStack === undefined || s.toStack === true),
      clauses: (s) =>
        s.card
          ? [
              `chose ${s.card}`,
              'shuffled the dilemma pile',
              s.toStack ? `placed ${s.card} on top of the dilemma stack` : `placed ${s.card} on top`,
            ]
          : ['found no dilemma', 'shuffled the dilemma pile'],
    },
  },
};
