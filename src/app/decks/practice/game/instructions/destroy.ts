// The game half of the instruction kind `destroy` (#3222, #3167): its run, its prompt, and its record with the record's
// check and log text. Its data half is `src/lib/instructions/destroy.ts`.
//
// The verb destroy of the shared interpreter (#2329), on the move primitive to the discard pile (`../toDiscardPile.ts`).
// It reads its selector (`DestroyOf`) and moves the cards it gives; no card row names the move.
//
// The record keeps the shape the one-card kinds wrote before the verb, so a saved game's log, its events and its
// replays read the same: `destroy` with the cards by name (Sickbay's `destroyThis`, and the events in play of the
// one-card kind `destroyEvent`, #2347). `discardPileEventsOf` (`gameEvents.ts`) reads it back as game events.

import { type DestroyInstruction, destroyNeedsNoPick, eventsCostBoundOf, eventsInPlayTest } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { destroyEventCandidates, inPlayPlaceOf } from '../../orders';
import { findInstanceAnywhere, type TableState } from '../../tableReducer';
import { cardsText } from '../../logWords';
import { moveCards } from '../move';
import { abilityCardOf, costRecordBound } from '../pending';
import { isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import { type DestroyPick, toDiscardPile } from '../toDiscardPile';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The records of a destroy that leads its stage. The cards a destroy destroyed (#2014, #2329, #2347), by name; none when
 * no event was in play or the card was gone. `placedOn` (#2959): the names of the cards that were placed on each of them,
 * in the same order, which went to the discard pile with it; absent when none had any. The resolving event's own destroy
 * (#2543, At What Cost?'s "Destroy this event."), `thisEvent`: the entry's end names the event going to the discard pile,
 * so the record names no card.
 */
export type DestroyRecord = { step: 'destroy'; cards: string[]; placedOn?: string[][] } | { step: 'destroy'; thisEvent: true };

/**
 * The names of the cards placed on each card of `ids` (#2959), which the move sends to the discard pile with it, the crew
 * of a placed ship too, in the order of `ids`; none when no card had any. Medical Teams' "When this event is destroyed,
 * you may place each personnel here at your headquarters mission" reads them from the `destroyed` event.
 */
export const placedOnNames = (table: TableState, ids: string[]): { placedOn?: string[][] } => {
  const on = ids.map((id) =>
    (findInstanceAnywhere(table, id)?.instance.placedOn ?? []).flatMap((c) => [c, ...(c.crew ?? [])]).map((c) => cardName(table, c.id)),
  );
  return on.some((names) => names.length) ? { placedOn: on } : {};
};

/**
 * Destroys the cards of the instruction's selector, or null when the stage does not fit:
 * - `thisCard`: the trigger's own card `source` while it is in the core, with the cards placed on it (#2190, Sickbay).
 *   A card gone already, or no trigger's card, is not destroyed, and the record names none;
 * - `eventsInPlay` (#2014, #2282, #2347): the player's pick among the candidates of `destroyEventCandidates`, with the
 *   cards placed on them. Exactly `count` distinct events with `exactly`; else one, or none while no event is in play.
 *   A pick that does not fit, or a move the table refuses, changes nothing.
 */
export function runDestroy(
  table: TableState,
  step: DestroyInstruction,
  source: string | undefined,
  pick?: DestroyPick,
): { table: TableState; record: DestroyRecord } | null {
  switch (step.of.kind) {
    case 'thisCard': {
      const here = source !== undefined && table.core.some((c) => c.id === source);
      return {
        table: here ? toDiscardPile(table, [source]) : table,
        record: { step: 'destroy', cards: here ? [cardName(table, source)] : [], ...(here ? placedOnNames(table, [source]) : {}) },
      };
    }
    case 'eventsInPlay': {
      if (!pick || !Array.isArray(pick.ids)) return null;
      const ids = [...new Set(pick.ids as unknown[])];
      // Desperate Sacrifice (#2558): the picks are the events kept, and every other candidate is destroyed.
      if (step.of.keep !== undefined) {
        const keep = Math.min(step.of.keep, pick.candidates.length);
        if (ids.length !== pick.ids.length || ids.length !== keep || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
          return null;
        const destroyed = pick.candidates.map((c) => c.id).filter((id) => !ids.includes(id));
        const after = destroyed.length ? moveCards(table, destroyed, { to: 'discard' }) : table;
        if (!after) return null;
        return {
          table: after,
          record: { step: 'destroy', cards: destroyed.map((id) => cardName(table, id)), ...placedOnNames(table, destroyed) },
        };
      }
      const wanted = step.of.exactly ? step.of.exactly.count : Math.min(1, pick.candidates.length);
      if (ids.length !== pick.ids.length || ids.length !== wanted || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
        return null;
      const picked = ids as string[];
      const moved = picked.length ? moveCards(table, picked, { to: 'discard' }) : table;
      if (!moved) return null;
      return { table: moved, record: { step: 'destroy', cards: picked.map((id) => cardName(table, id)), ...placedOnNames(table, picked) } };
    }
  }
}

/**
 * The stage's run of a destroy (#2329): Sickbay's own card (#2190), out of the core with the cards on it; or (#2347) the
 * events in play the player picks, "Destroy an event." (#2014) and Azetbur Visionary Chancellor's three (#2282).
 */
function runDestroyStage(step: DestroyInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  const { subject } = stage;
  // At What Cost?'s "Destroy this event." (#2543): the resolving event, as the last instruction of its model, whose end
  // (`finishResolving`) moves it to the discard pile, so the instruction moves nothing itself.
  if (step.of.kind === 'thisCard' && subject.kind === 'resolving') {
    if (!subject.last) return null;
    return { ...stage, record: { step: 'destroy', thisEvent: true } };
  }
  // An order's event in the core (#2653): Point Blank Strike's "Otherwise, destroy this event." after its engagement.
  if (step.of.kind === 'thisCard' && subject.kind !== 'trigger' && subject.kind !== 'order') return null;
  // Signs of Sentience (#2555), Moment of Triumph (#2558): an event of a cost below a number the order's cost
  // recorded, the count of its reveal or the cost of the personnel it stopped; Vorta Discipline (#2646): one of a cost
  // equal to or less than the cost of the personnel it killed. `costBound` is 0 for a subject that is not an order.
  const costBound = step.of.kind === 'eventsInPlay' ? eventsCostBoundOf(step.of) : undefined;
  const bound = costBound ? stage.costBound(costBound) : 0;
  const pick =
    step.of.kind === 'eventsInPlay'
      ? { ids: input.ids, candidates: destroyEventCandidates(stage.table, eventsInPlayTest(step.of, bound)) }
      : undefined;
  const ran = runDestroy(stage.table, step, abilityCardOf(subject), pick);
  if (!ran) return null;
  // The event destroyed, for a draw of its cost after it (#2547, Worth the Price): one picked event.
  const picked =
    pick && Array.isArray(pick.ids) && pick.ids.length === 1 ? findInstanceAnywhere(stage.table, pick.ids[0])?.instance : stage.picked;
  return { ...stage, table: ran.table, record: ran.record, picked };
}

/** The prompt of a destroy of the player's pick (#2347), the panel's words the selector's. This card needs no input. */
function destroyPrompt(
  step: DestroyInstruction,
  { table, game, send, pendingOrder, pendingTrigger }: PromptContext,
): ResolveStep | undefined {
  const of = step.of;
  // At What Cost?'s "Destroy this event." (#2543) is a confirm, so the player makes the play's choice (+7) first,
  // and Cancel stays until then.
  if (of.kind === 'thisCard' && !pendingTrigger) {
    return {
      step: 'orderCost',
      task: 'Destroy this event',
      action: 'Destroy',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  }
  if (of.kind !== 'eventsInPlay') return undefined;
  // Desperate Sacrifice (#2558): the player picks the events to keep, and the rest are destroyed. With no more than
  // `keep` events, a confirm keeps them all.
  if (of.keep !== undefined) {
    const events = destroyEventCandidates(table);
    if (events.length <= of.keep) {
      return {
        step: 'orderCost',
        task: events.length ? 'Keep each of your events' : 'You command no other event',
        action: 'Done',
        count: 0,
        noPick: true,
        cards: [],
        onPay: () => send({ ids: events.map((c) => c.id) }),
      };
    }
    return {
      step: 'orderCost',
      task: `Choose ${of.keep} of your events to keep; destroy each other event`,
      action: 'Keep',
      count: of.keep,
      cards: events,
      onPay: (ids) => send({ ids }),
    };
  }
  // Azetbur Visionary Chancellor (#2282): exactly `count` events of the test.
  if (of.exactly) {
    return {
      step: 'orderCost',
      task: `Destroy ${of.exactly.count} of your ${of.exactly.testText}`,
      action: 'Destroy',
      count: of.exactly.count,
      cards: destroyEventCandidates(table, of.exactly.test),
      onPay: (ids) => send({ ids }),
    };
  }
  // "Destroy an event." (#2014): an event in the core or placed on a mission card, or none. Signs of Sentience
  // (#2555): only an event of a cost below the count its reveal of the hand recorded; Vorta Discipline (#2646): of a
  // cost equal to or less than the cost of the personnel its cost killed.
  const used = pendingOrder ? game.log[pendingOrder.entry] : undefined;
  const costBound = eventsCostBoundOf(of);
  const bound = costBound && used?.kind === 'orderUsed' ? costRecordBound(used.cost, costBound) : 0;
  return {
    step: 'destroyEvent',
    events: destroyEventCandidates(table, eventsInPlayTest(of, bound)),
    placeOf: (id) => inPlayPlaceOf(table, id),
    onDestroy: (id) => send({ ids: id ? [id] : [] }),
  };
}

/** The game half of `destroy`. */
export const destroyRunner: InstructionRunner<DestroyInstruction, DestroyRecord> = {
  recordName: () => 'destroy',
  // The trigger's own card destroyed (#2190, Sickbay).
  leadsWithoutInput: destroyNeedsNoPick,
  run: runDestroyStage,
  prompt: destroyPrompt,
  records: {
    destroy: {
      // As before the move (#3222): `thisEvent` only true; `placedOn` one list of names for each card; else the cards.
      isValid: (s) => {
        if ('thisEvent' in s) return s.thisEvent === true;
        if ('placedOn' in s && s.placedOn !== undefined)
          return isNames(s.cards) && Array.isArray(s.placedOn) && s.placedOn.length === s.cards.length && s.placedOn.every(isNames);
        return isNames(s.cards);
      },
      // The event's own destroy (#2543): the entry's end says it, "and At What Cost? went to the discard pile".
      clauses: (s) => ('thisEvent' in s ? [] : [`destroyed ${s.cards.length ? cardsText(s.cards) : 'no event'}`]),
    },
  },
};
