// The game half of the instruction kind `return` (#3223, #3167): its run, its prompt, its record with the record's check
// and log text, and the roll of a random return. Its data half is `src/lib/instructions/return.ts`.
//
// The verb return of the shared interpreter (#2553), the effect's, on the move primitive to the hand: Rule of
// Acquisition #76's "Return a Rule to its owner's hand." The events in play the player picks (`ReturnInstruction`), each to its
// owner's hand, which in a practice game is the player's own. The cards placed on an event go to the discard pile, as
// every move of that event sends them (`tableReducer`). The record names the cards, and `returnedEventsOf`
// (`gameEvents.ts`) reads it back as the game event `returned`. A cost's return of the card itself is the cost step's
// (`costStepPaid`).

import { downloadTakes, type DownloadTest, type EventsInPlayOf, type ReturnInstruction } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import type { CardInstance, TableState } from '../../tableReducer';
import { personnelCandidateGroups } from '../../personnelChoice';
import { destroyEventCandidates } from '../../orders';
import { insteadKillCandidatesOf } from '../../triggers';
import { cardsText } from '../../logWords';
import { isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import { moveCards } from '../move';
import { abilityCardOf } from '../pending';
import { selectedCardsOf } from '../select';
import type { DestroyPick } from '../toDiscardPile';
import { withResolvingInProgress } from '../effectInProgress';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The record of a return: the events a return put into the hand (#2553, Rule of Acquisition #76), by name; none when no
 * candidate was in play. `atRandom` (#2784): one personnel present the page rolled, not events the player picked.
 */
export interface ReturnRecord {
  step: 'return';
  cards: string[];
  atRandom?: true;
}

/**
 * Returns the player's pick among the candidates to the hand, or null when the pick does not fit: exactly `count`
 * distinct candidates, or every candidate when fewer are in play, so none while none is ("you may take that action even
 * if it will have no effect", Glossary › actions › Effects, p. 15). A move the table refuses changes nothing.
 */
export function runReturn(
  table: TableState,
  of: Pick<EventsInPlayOf, 'exactly'>,
  pick: DestroyPick,
): { table: TableState; record: ReturnRecord } | null {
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
export function runReturnSelected(table: TableState, ids: readonly string[]): { table: TableState; record: ReturnRecord } | null {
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
): { table: TableState; record: ReturnRecord } | null {
  const candidates = insteadKillCandidatesOf(table, sourceId);
  if (!candidates.length) return { table, record: { step: 'return', cards: [], atRandom: true } };
  if (typeof roll !== 'number' || !(roll >= 0 && roll < 1)) return null;
  const id = candidates[Math.floor(roll * candidates.length)];
  const moved = moveCards(table, [id], { to: 'hand' });
  return moved ? { table: moved, record: { step: 'return', cards: [cardName(table, id)], atRandom: true } } : null;
}

/** The stage's run of a return, which leads its stage. */
function runReturnStage(step: ReturnInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  if (!stage.lead) return null;
  // The verb return (#2553): the events in play of the test the player picks, to the hand, Rule of Acquisition #76's
  // "Return a Rule to its owner's hand.", the order's own card a candidate; or (#2784) one personnel at random present
  // with the ability's own card, on the page's roll.
  const source = abilityCardOf(stage.subject);
  // Or (#2880) the personnel the trigger's use named, Phlox Damaged Doctor's "return that personnel to his or her
  // owner's hand".
  const ran =
    step.of.kind === 'eventSubject'
      ? runReturnSelected(stage.table, selectedCardsOf(step.of, stage.triggerEntry, stage.table))
      : step.of.kind === 'randomPresent'
        ? runReturnRandom(stage.table, source, input.roll)
        : // Willard Decker Recommended Replacement (#2910): one personnel of the test the player commands, his own card too.
          step.of.kind === 'commandedPersonnel'
          ? runReturn(stage.table, {}, { ids: input.ids, candidates: returnPersonnelCandidates(stage.table, step.of.test) })
          : runReturn(stage.table, step.of, { ids: input.ids, candidates: destroyEventCandidates(stage.table, step.of.exactly?.test) });
  if (!ran) return null;
  return { ...stage, table: ran.table, record: ran.record };
}

/** The prompt of a stage that a return leads. */
function returnPrompt(step: ReturnInstruction, { table, send }: PromptContext): ResolveStep | undefined {
  // The verb return (#2553), Rule of Acquisition #76's "Return a Rule to its owner's hand.": the events in play of
  // the test, the order's own card among them; every one when fewer than `count`, so none with none in play.
  const of = step.of;
  // Phlox Damaged Doctor (#2880): the personnel the trigger's use named, which a take returns with no input.
  if (of.kind === 'eventSubject') return undefined;
  // Rachel Garrett (#2784): a confirm, then the page rolls the personnel; with none present none returns.
  if (of.kind === 'randomPresent')
    return {
      step: 'orderCost',
      task: "Return one of your personnel present, at random, to his or her owner's hand",
      action: 'Return',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  // Willard Decker Recommended Replacement (#2910): one personnel of the test the player commands, his own card too.
  if (of.kind === 'commandedPersonnel') {
    const cards = returnPersonnelCandidates(table, of.test);
    return {
      step: 'orderCost',
      task: `Return ${of.testText} to his or her owner's hand`,
      action: 'Return',
      count: Math.min(1, cards.length),
      cards,
      ...(cards.length ? {} : { noPick: true as const }),
      onPay: (ids) => send({ ids }),
    };
  }
  const cards = destroyEventCandidates(table, of.exactly?.test);
  const count = Math.min(of.exactly?.count ?? 1, cards.length);
  return {
    step: 'orderCost',
    task: `Return ${of.exactly ? `a ${of.exactly.testText}` : 'an event'} to its owner's hand`,
    action: 'Return',
    count,
    cards,
    ...(count === 0 ? { noPick: true as const } : {}),
    onPay: (ids) => send({ ids }),
  };
}

/** The game half of `return`. */
export const returnRunner: InstructionRunner<ReturnInstruction, ReturnRecord> = {
  recordName: () => 'return',
  // The personnel the use named back to the hand (#2880, Phlox Damaged Doctor).
  leadsWithoutInput: (step) => step.of.kind === 'eventSubject',
  run: runReturnStage,
  prompt: returnPrompt,
  // A return of a random personnel present (#2784, Rachel Garrett) carries the roll, so undo, redo and a reload return the
  // same one. It never replaces a roll the action has, and it rolls with or without an order.
  roll: (step, _table, action) =>
    step.of.kind === 'randomPresent' && action.roll === undefined ? { ...action, roll: Math.random() } : undefined,
  records: {
    return: {
      // No check of its own but the cards (#3223): `atRandom` is not checked, as before the move.
      isValid: (s) => isNames(s.cards),
      // Rule of Acquisition #76 (#2553): "returned Rule of Acquisition #76 to hand".
      clauses: (s) => [
        s.cards.length ? `returned ${cardsText(s.cards)} to hand` : s.atRandom ? 'returned no personnel' : 'returned no event',
      ],
    },
  },
};
