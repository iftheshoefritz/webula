// The game half of the instruction kind `unstop` (#3224, #3167): its run, its prompt, and its record with its check and
// log text. Its data half is `src/lib/instructions/unstop.ts`.
//
// The verb unstop (#2347) is the set primitive of `../stop.ts` with `stopped: false`, the status of Glossary › stopped
// (p. 19) cleared by a card's text before the turn's end does it: "At this time, all stopped cards commanded by all
// players become unstopped" (3. Discard Excess Cards, p. 13). Its record keeps the shape the kind wrote before, `unstop`
// with the cards by name, and `stoppedEventsOf` (`game/events/personnelRemoved.ts`) reads it back as one `unstopped`
// event.

import { unstopPickFits, type UnstopInstruction } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { unstopCandidates } from '../../orders';
import type { CardInstance, TableState } from '../../tableReducer';
import { cardsText } from '../../logWords';
import { orderLeftPresent, triggerUnstopCandidatesOf } from '../pending';
import { isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import { setStatus } from '../stop';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/** The record of an unstop (#2020): the names of the personnel it unstopped, none for a use that picked no one. */
export type UnstopRecord = { step: 'unstop'; cards: string[] };

/**
 * Unstops the player's pick `picked` of the candidates of an unstop (#2020, #2197): distinct, no more than the instruction
 * takes (`upTo`, twice that for Fel Hands-on's two groups, every candidate for `each` and `anyNumber`), in two equal
 * groups for `pairedWith`, and each of a different species for `differentSpecies`. Null for a pick that does not fit,
 * which changes nothing. A pick of none is a use that unstops no one.
 */
export function runUnstop(
  table: TableState,
  step: UnstopInstruction,
  candidates: readonly CardInstance[],
  picked: unknown,
): { table: TableState; record: UnstopRecord } | null {
  if (!Array.isArray(picked)) return null;
  const ids = [...new Set(picked as unknown[])];
  const allowed = new Map(candidates.map((c) => [c.id, c]));
  const most = step.pairedWith ? step.upTo * 2 : step.each || step.anyNumber ? candidates.length : step.upTo;
  if (ids.length !== picked.length || ids.length > most || !ids.every((id) => typeof id === 'string' && allowed.has(id))) return null;
  const unstopped = ids as string[];
  if (
    !unstopPickFits(
      step,
      unstopped.map((id) => allowed.get(id)!.card),
    )
  )
    return null;
  return {
    table: setStatus(table, unstopped, { stopped: false }),
    record: { step: 'unstop', cards: unstopped.map((id) => cardName(table, id)) },
  };
}

/**
 * The stage's run of an unstop (#2347), which leads its stage, on the set primitive: Furel Resistance Scout (#2020), from 0 to `upTo` distinct
 * candidates (`unstopCandidates`). A trigger's (#2197) reads the place its use recorded; `each` takes every candidate,
 * with no pick.
 */
function runUnstopStage(step: UnstopInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  if (!stage.lead) return null;
  const { subject, state } = stage;
  if (subject.kind !== 'order' && subject.kind !== 'trigger') return null;
  const candidates =
    subject.kind === 'order'
      ? unstopCandidates(stage.table, step, subject.pending.id, orderLeftPresent(state.log[subject.pending.entry]))
      : triggerUnstopCandidatesOf(state, subject.pending, step);
  const ran = runUnstop(stage.table, step, candidates, step.each ? candidates.map((c) => c.id) : input.ids);
  if (!ran) return null;
  return { ...stage, table: ran.table, record: ran.record };
}

/** The prompt of a stage that an unstop leads. */
function unstopPrompt(
  step: UnstopInstruction,
  { table, game, send, sourceId, pendingOrder, pendingTrigger }: PromptContext,
): ResolveStep | undefined {
  // Furel Resistance Scout (#2020): the stopped personnel that pass the test, from none to `upTo` of them. A
  // trigger's (#2197) reads the place its use recorded; Fel Hands-on's two groups must be of one size.
  const cards = sourceId
    ? unstopCandidates(table, step, sourceId, pendingOrder ? orderLeftPresent(game.log[pendingOrder.entry]) : [])
    : pendingTrigger
      ? triggerUnstopCandidatesOf(game, pendingTrigger, step)
      : null;
  if (!cards) return undefined;
  const byId = new Map(cards.map((c) => [c.id, c]));
  // "Unstop each of …" (#2402, Homeward Bound's order): every candidate, shown, with no pick.
  if (step.each)
    return {
      step: 'orderCost',
      task: `Unstop each ${step.testText}`,
      action: 'Unstop',
      count: cards.length,
      upTo: true,
      each: true,
      cards,
      onPay: () => send({}),
    };
  return {
    step: 'orderCost',
    task: step.pairedWith
      ? `Unstop up to ${step.upTo} ${step.testText} and as many ${step.pairedWith.testText}`
      : step.anyNumber
        ? `Unstop any number of ${step.testText}${step.differentSpecies ? ', each a different species' : ''}`
        : `Unstop up to ${step.upTo} ${step.testText}`,
    action: 'Unstop',
    count: step.pairedWith ? step.upTo * 2 : step.anyNumber ? cards.length : step.upTo,
    upTo: true,
    cards,
    ...(step.pairedWith || step.differentSpecies
      ? {
          accepts: (ids: string[]) =>
            unstopPickFits(
              step,
              ids.map((id) => byId.get(id)?.card),
            ),
        }
      : {}),
    onPay: (ids) => send({ ids }),
  };
}

/** The game half of `unstop`. */
export const unstopRunner: InstructionRunner<UnstopInstruction, UnstopRecord> = {
  recordName: () => 'unstop',
  // "Unstop each of …" (#2197, Savar Alien Pawn): every candidate.
  leadsWithoutInput: (step) => step.each === true,
  run: runUnstopStage,
  prompt: unstopPrompt,
  records: {
    unstop: {
      isValid: (s) => isNames(s.cards),
      clauses: (s) => [`unstopped ${s.cards.length ? cardsText(s.cards) : 'no one'}`],
    },
  },
};
