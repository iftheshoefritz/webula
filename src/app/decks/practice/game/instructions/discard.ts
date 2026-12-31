// The game half of the instruction kind `discard` (#3222, #3167): its run, its prompt, its record with the record's
// check and log text, and the roll of a random discard from the hand. Its data half is `src/lib/instructions/discard.ts`.
//
// The verb discard of the shared interpreter (#2329), on the move primitive to the discard pile (`../toDiscardPile.ts`).
// It reads its selector (`DiscardOf`) and moves the cards it gives; no card row names the move.
//
// The records keep the shapes the one-card kinds wrote before the verb, so a saved game's log, its events and its
// replays read the same: the count `discardedTop` on the stage's record (Quintessence's `discardTop`), and `discard` with
// the cards by name (the hand's pick of the one-card kind `discardFromHand`, #2353). `discardPileEventsOf`
// (`gameEvents.ts`) reads them back as game events.

import { printedCost } from '../../../../../lib/playCost';
import {
  cardSourceText,
  discardableFromHand,
  type DiscardInstruction,
  type DiscardOf,
  type FromHand,
  fromHandWithCount,
  handCount,
  instructionOf,
  missionsCounted,
} from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import type { CardInstance, TableState } from '../../tableReducer';
import { tableViewOf } from '../../tableView';
import { cardsText } from '../../logWords';
import { moveCards } from '../move';
import { downloadedCostOf, isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import { sourceCardsOf } from '../select';
import { toDiscardPile } from '../toDiscardPile';
import type { EffectStepInput } from '../state';
import { drawWanted } from './draw';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The record of a discard that leads its stage: the cards by name. `ids` (#2910): the cards a cost's discard of the top
 * of the draw deck took, for a pick of "any other card" after it. `fromTop` (#2958): a discard of the top of the draw
 * deck, not of the hand, so its event says so. A discard after the lead writes the tail's `discardedTop`,
 * `discardedTopCards` or `discardedAtRandom` instead (`EffectStepTail`).
 */
export interface DiscardRecord {
  step: 'discard';
  cards: string[];
  ids?: string[];
  fromTop?: true;
}

/** The cards a discard's selector takes with no pick, in order: the top or the bottom of the draw deck, as many as it holds. */
export function discardedCardsOf(table: TableState, of: DiscardOf, downloaded: readonly CardInstance[], picks = 0): CardInstance[] {
  switch (of.kind) {
    case 'drawDeckTop': {
      // Quintessence (#1904): as many as the printed cost of the card the download took. Robin Lefler Mission Specialist
      // (#3056): one for each card the stage's lead moved, `picks`.
      const count =
        typeof of.count === 'number'
          ? of.count
          : of.count.kind === 'perPick'
            ? picks
            : downloaded.reduce((sum, c) => sum + printedCost(c.card), 0);
      return table.drawDeck.slice(0, count);
    }
    case 'drawDeckBottom':
      // Kira Nerys Rescuer (#2911): the bottom cards, in the deck's order.
      return of.count > 0 ? table.drawDeck.slice(-of.count) : [];
    case 'fromHand':
      // The player's pick, which `runDiscardFromHand` reads from the input.
      return [];
    case 'randomFromHand':
      // The page's roll, which `runDiscardRandom` reads from the input.
      return [];
  }
}

/**
 * Discards one card of the hand at random (#2531, the selector `randomFromHand`): the card at `roll`, a number from 0 to
 * 1 the page rolled (`withShuffleOrders`), of the hand as the stage's instructions before it left it, so undo, redo and a
 * reload discard the same card. An empty hand discards nothing; null for a hand with cards and no roll. The names of the
 * cards discarded, none or one.
 */
export function runDiscardRandom(table: TableState, roll: unknown): { table: TableState; cards: string[] } | null {
  if (!table.hand.length) return { table, cards: [] };
  if (typeof roll !== 'number' || !(roll >= 0 && roll < 1)) return null;
  const card = table.hand[Math.floor(roll * table.hand.length)];
  const moved = moveCards(table, [card.id], { to: 'discard' });
  return moved ? { table: moved, cards: [cardName(table, card.id)] } : null;
}

/**
 * Discards the cards of the instruction's selector; the stage's record counts them (`discardedTop`), or, where the discard leads
 * its stage (#2554, Vendetta's option "place it in your discard pile"), names them (`cards`).
 */
export function runDiscard(
  table: TableState,
  step: DiscardInstruction,
  downloaded: readonly CardInstance[],
  picks = 0,
): { table: TableState; discardedTop: number; cards: string[]; ids: string[] } {
  const cards = discardedCardsOf(table, step.of, downloaded, picks);
  return {
    table: toDiscardPile(
      table,
      cards.map((c) => c.id),
    ),
    discardedTop: cards.length,
    cards: cards.map((c) => cardName(table, c.id)),
    ids: cards.map((c) => c.id),
  };
}

/**
 * Discards the cards of the hand the player picked, `ids` (#2353, the selector `fromHand`): exactly as many as the instruction
 * asks for, or the whole hand when it holds fewer, each one that passes the test (#1904, Six of Ten). Null for a pick
 * that does not fit or a move the table refuses, and for no card at all where the discard is a cost: of the instructions after it in its stage (`costOf`,
 * #1745, the discard of "discard a card from hand to draw") or, with a test, of the stages after it (#1904). The record
 * names the cards, `discard`, as the one-card kind `discardFromHand` wrote it.
 */
export function runDiscardFromHand(
  table: TableState,
  of: FromHand,
  ids: readonly string[],
  costOf: boolean,
  most?: number,
): { table: TableState; record: DiscardRecord } | null {
  const picked = [...new Set(ids)];
  const allowed = discardableFromHand(of, table.hand);
  // With `upToSource` (#2548, Rescue Captives), any number from 0 to `most`, the cards its source holds; with `anyNumber`
  // (#2877, Amaros Freedom Fighter), any number of the cards that pass the test.
  const upTo = of.upToSource !== undefined || of.anyNumber === true;
  const n = upTo ? Math.min(most ?? 0, allowed.length) : handCount(of, allowed.length);
  if (
    picked.length !== ids.length ||
    (upTo ? picked.length > n : picked.length !== n) ||
    !picked.every((id) => allowed.some((c) => c.id === id))
  )
    return null;
  if (!upTo && n === 0 && (costOf || of.test)) return null;
  const moved = picked.length ? moveCards(table, picked, { to: 'discard' }) : table;
  if (!moved) return null;
  return { table: moved, record: { step: 'discard', cards: picked.map((id) => cardName(table, id)) } };
}

/** The stage's run of a discard. */
function runDiscardStage(step: DiscardInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  const { lead, subject } = stage;
  if (step.of.kind === 'fromHand') {
    // The verb discard on the hand's pick (#2353, `discardFromHand`): the cards the input names.
    if (!lead || !Array.isArray(input.ids)) return null;
    // Rescue Captives (#2548): any number of cards, up to as many as the source holds.
    const most = step.of.upToSource
      ? sourceCardsOf(stage.table, step.of.upToSource).length
      : step.of.anyNumber
        ? // Amaros Freedom Fighter (#2877): any number of the cards that pass the test.
          stage.table.hand.length
        : undefined;
    // Allies on the Inside (#2603): as many as the printed cost of the card the order's download took; Drapanas
    // Outbreak Historian (#2875): two for each completed mission.
    const of = fromHandWithCount(step.of, {
      downloadedCost: subject.kind === 'order' ? downloadedCostOf(subject.pending.steps ?? []) : 0,
      completedMissions: stage.start.missions.filter((s) => s.completed === true).length,
      // Rhomboid Dronegar Sector (#2863): one for each headquarters mission.
      missionsCounted: (test) => missionsCounted(tableViewOf(stage.table), test),
    });
    const ran = runDiscardFromHand(stage.table, of, input.ids, subject.stage.steps.length > 1, most);
    if (!ran) return null;
    return { ...stage, table: ran.table, record: ran.record, discarded: ran.record.cards.length };
  }
  if (step.of.kind === 'randomFromHand') {
    // The verb discard on the page's roll (#2531, Disruptive Presence): one card of the hand at random.
    const ran = runDiscardRandom(stage.table, input.roll);
    if (!ran) return null;
    if (lead) return { ...stage, table: ran.table, record: { step: 'discard', cards: ran.cards } };
    return { ...stage, table: ran.table, tail: { ...stage.tail, discardedAtRandom: ran.cards } };
  }
  // The verb discard (#2329): Quintessence's top of the draw deck (#1904), as the draw deck holds. A cost (#2872,
  // Broca "Leader" of the Cardassian Union) is paid in full or refused.
  // Kira Nerys Rescuer (#2911): the bottom of the draw deck, as it holds.
  const cost = step.of.kind === 'drawDeckTop' && step.of.cost;
  if (cost && typeof step.of.count === 'number' && stage.table.drawDeck.length < step.of.count) return null;
  const ran = runDiscard(stage.table, step, stage.downloaded, stage.removedCount);
  // A cost's cards by id (#2910), for Ocett Dogged Rival's "any other card" after it.
  // The names of a discard of the top (#2958), for a row that reads the discarded card (Four of Twelve).
  const fromTop = step.of.kind === 'drawDeckTop';
  if (lead)
    return {
      ...stage,
      table: ran.table,
      record: {
        step: 'discard',
        cards: ran.cards,
        ...(cost ? { ids: ran.ids } : {}),
        ...(fromTop ? { fromTop: true as const } : {}),
      },
    };
  return {
    ...stage,
    table: ran.table,
    tail: { ...stage.tail, discardedTop: ran.discardedTop, ...(fromTop ? { discardedTopCards: ran.cards } : {}) },
  };
}

/**
 * The prompt of a stage that a discard leads (#2353): the hand's pick has a panel, the top of the draw deck none; where
 * the top leads its stage (#2554, Vendetta's option "place it in your discard pile"), a confirm.
 */
function discardPrompt(
  step: DiscardInstruction,
  { table, send, steps, pendingOrder, anyMissionCompleted }: PromptContext,
): ResolveStep | undefined {
  // Kira Nerys Rescuer (#2911): the bottom of the draw deck, a confirm too.
  if (step.of.kind === 'drawDeckBottom')
    return {
      step: 'orderCost',
      task: step.of.count === 1 ? 'Discard the bottom card of your deck' : `Discard the bottom ${step.of.count} cards of your deck`,
      action: 'Discard',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  if (step.of.kind === 'drawDeckTop')
    return {
      step: 'orderCost',
      task: step.of.count === 1 ? 'Discard the top card of your deck' : `Discard the top ${step.of.count} cards of your deck`,
      action: 'Discard',
      count: 0,
      noPick: true,
      cards: [],
      // A cost is paid in full or not at all (#2872, Broca "Leader" of the Cardassian Union).
      ...(step.of.cost && typeof step.of.count === 'number' && table.drawDeck.length < step.of.count ? { accepts: () => false } : {}),
      onPay: () => send({}),
    };
  // First Unstable (#2849): a random discard that leads its stage, a "may" cost, is a confirm; the page rolls it.
  if (step.of.kind === 'randomFromHand')
    return {
      step: 'orderCost',
      task: 'Discard a random card from hand',
      action: 'Discard',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  if (step.of.kind !== 'fromHand') return undefined;
  // Amaros Freedom Fighter (#2877): any number of the cards of the hand that pass the test.
  if (step.of.anyNumber) {
    const cards = discardableFromHand(step.of, table.hand);
    return {
      step: 'orderCost',
      task: 'Discard any number of cards from hand',
      action: 'Discard',
      count: cards.length,
      upTo: true,
      cards,
      onPay: (ids) => send({ ids }),
    };
  }
  // Rescue Captives (#2548): any number of cards, up to as many as the opponent's brig holds of the player's.
  if (step.of.upToSource) {
    const most = Math.min(sourceCardsOf(table, step.of.upToSource).length, discardableFromHand(step.of, table.hand).length);
    return {
      step: 'orderCost',
      task: `Discard up to ${most} card${most === 1 ? '' : 's'} from hand to take as many of your personnel from ${cardSourceText(step.of.upToSource)}`,
      action: 'Discard',
      count: most,
      upTo: true,
      cards: discardableFromHand(step.of, table.hand),
      onPay: (ids) => send({ ids }),
    };
  }
  // A discard of one card to draw (#1745): Downfallen Civilization draws 3 while no mission slot is completed.
  const drawAfter = instructionOf(steps.slice(1), 'draw');
  if (drawAfter && step.of.count === 1)
    return {
      step: 'discardDraw',
      draw: drawWanted(drawAfter.count, { anyCompleted: anyMissionCompleted }) ?? 0,
      // A discard with a test (#2872, Trellium-D's "non-personnel card") lists only the cards that pass it.
      hand: discardableFromHand(step.of, table.hand),
      ...(table.hand.length ? { handHeld: true as const } : {}),
      onDiscardDraw: (id) => send({ ids: [id] }),
    };
  // A discard with a test (#1904, Six of Ten) lists only the cards of the hand that pass it.
  const hand = discardableFromHand(step.of, table.hand);
  // Allies on the Inside (#2603): as many as the printed cost of the card the order's download took; Drapanas
  // Outbreak Historian (#2875): two for each completed mission.
  const of = fromHandWithCount(step.of, {
    downloadedCost: pendingOrder ? downloadedCostOf(pendingOrder.steps) : 0,
    completedMissions: table.missions.filter((s) => s.completed === true).length,
    // Rhomboid Dronegar Sector (#2863): one for each headquarters mission.
    missionsCounted: (test) => missionsCounted(tableViewOf(table), test),
  });
  return { step: 'discardFromHand', count: handCount(of, hand.length), hand, onDiscard: (ids) => send({ ids }) };
}

/** The game half of `discard`. */
export const discardRunner: InstructionRunner<DiscardInstruction, DiscardRecord> = {
  recordName: () => 'discard',
  // Each discard that leads a trigger's stage waits for the player: a pick of the hand, or a confirm.
  leadsWithoutInput: () => false,
  run: runDiscardStage,
  prompt: discardPrompt,
  // A random discard from the hand (#2531, Disruptive Presence) carries the roll, so undo, redo and a reload discard the
  // same card. It never replaces a roll the action has, and it rolls with or without an order: the stage of Disruptive
  // Presence downloads, shuffles and discards at random, so it needs both.
  roll: (step, _table, action) =>
    step.of.kind === 'randomFromHand' && action.roll === undefined ? { ...action, roll: Math.random() } : undefined,
  records: {
    discard: {
      // Only the cards are checked, as before the move (#3222): one refused record empties a saved game's whole log.
      isValid: (s) => isNames(s.cards),
      clauses: (s) => [`discarded ${s.cards.length ? cardsText(s.cards) : 'no card'}`],
    },
  },
};
