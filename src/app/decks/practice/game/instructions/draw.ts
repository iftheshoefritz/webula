// The game half of the instruction kind `draw` (#3217, #3167): its run, its prompt, its record with the record's check
// and log text, and the roll of a draw of dilemmas. Its data half is `src/lib/instructions/draw.ts`.
//
// The verb draw of the shared interpreter (#2297, #2355), on the move primitive from the draw deck into the hand. Play and
// Draw Cards (p. 8): "you may play cards from your hand and draw cards from your deck", and › Drawing Cards: "You may pay
// one counter to draw a card." A card's draw pays no counter. A draw row names a count
// (`DrawCount`): a fixed number, up to a number the player picks, the printed cost of a personnel the player picks, one
// if the card the instruction before picked passes a test, one per mission, one per card of a selector, or one per different
// affiliation among the personnel of a selector. The verb draws as
// many as the draw deck holds, the top card first, and no card row names the move.
//
// The records keep the shapes the kind wrote before the verb, so a saved game's log and its replays read the same: a
// lead draw is `draw` with the count it drew (and the personnel of a cost count), and a draw after the first instruction of its
// stage is the tail's `drew`. `drewEventsOf` (`game/events/draw.ts`) reads them back as `drew`, as the manual Draw gives it.

import {
  type CardSelector,
  type CostBound,
  type DownloadedCard,
  type DrawCount,
  downloadTakes,
  type DrawInstruction,
  missionsCounted,
} from '../../../../../lib/effectSteps';
import { rowCardTitleOf } from '../../../../../lib/cardTitle';
import { differentAffiliations } from '../../../../../lib/costModels/model';
import { printedCost } from '../../../../../lib/playCost';
import { affiliationOf } from '../../keptAffiliation';
import { personnelCandidateGroups, presentPersonnelGroups } from '../../personnelChoice';
import { type CardInstance, drawReshuffles, findInstanceAnywhere, shuffledIds, type TableState, tableReducer } from '../../tableReducer';
import { tableViewOf } from '../../tableView';
import type { ConditionAt, TableReader } from '../../../../../lib/tableView';
import type { ResolveStep } from '../../ResolvingPanel';
import { cardsCountText } from '../../logWords';
import { moveCards } from '../move';
import { isIndex, type RecordEntry } from '../record/entries';
import { costRecordBound } from '../pending';
import { eventPlayedCardOf, selectedCardsOf, sourceCardsOf } from '../select';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/** The cards a draw instruction draws, before the clamp to the draw deck, or null for a count the player picks. */
export function drawWanted(
  count: DrawCount,
  facts: {
    anyCompleted: boolean;
    picked?: DownloadedCard | null;
    played?: DownloadedCard | null;
    reader?: TableReader;
    /** The played card's place, which an `instead` condition reads (#2874); none with no reader. */
    at?: ConditionAt;
  },
): number | null {
  if (count.kind === 'perMission') return facts.reader ? missionsCounted(facts.reader, count) : 0;
  if (count.kind === 'fixed' && count.instead && facts.reader && count.instead.while.holds(facts.reader, facts.at))
    return count.instead.count;
  if (count.kind === 'fixed') return !facts.anyCompleted && count.withoutCompleted !== undefined ? count.withoutCompleted : count.count;
  if (count.kind === 'pickedCost') return facts.picked ? Number(facts.picked.cost) || 0 : 0;
  if (count.kind === 'ifPicked')
    return downloadTakes(count, facts.picked) && (!count.andPlayed || downloadTakes(count, facts.played)) ? count.count : 0;
  return null;
}

/** The cards a draw of `wanted` takes from a draw deck of `deck` cards, the count clamped to `0..most`. */
export const drawUpToCount = (most: number, wanted: number, deck: number): number => Math.max(0, Math.min(Math.floor(wanted), most, deck));

/** What a draw's count reads besides the player's input: the table as the stage started, and the instruction before's pick. */
export interface DrawContext {
  start: TableState;
  anyCompleted: boolean;
  picked?: CardInstance;
  /** The trigger's entry, which a count over a selector reads (#2283); none for another subject. */
  triggerEntry?: RecordEntry;
  /** The cards the stage's lead took (#2543), for a draw of as many (`perPick`). */
  picks?: number;
  /** The played card's place (#2874), for a fixed count `instead` while a condition holds "at this mission". */
  at?: ConditionAt;
  /** The trigger's source card (#2916), for a personnel's cost count of a personnel `present` with it. */
  sourceId?: string;
  /** A number the order's cost recorded (#3052), for a `recordedCost` count; none for another subject. */
  costBound?: (bound: CostBound) => number;
}

/**
 * Draws the top `wanted` cards of the draw deck into the hand, in order, through the move primitive: as many as the deck
 * holds, 0 included. Null when a move does not happen, so a failed draw changes nothing.
 */
export function drawCards(table: TableState, wanted: number): { table: TableState; count: number } | null {
  const ids = table.drawDeck.slice(0, Math.max(0, wanted)).map((c) => c.id);
  const next = moveCards(table, ids, { to: 'hand' });
  return next ? { table: next, count: ids.length } : null;
}

/**
 * Draws up to `wanted` dilemmas from the dilemma pile into the dilemma hand (#2657), each a counted draw of the attempt's
 * choice, as a tap on the pile in the choice is (`drawCard` with `counted`): as many as the pile holds. A draw that
 * reaches a face-up dilemma shuffles the whole pile first, in the order `order` gives (`drawReshuffles`). Null when a
 * draw does not happen.
 */
export function drawDilemmas(
  table: TableState,
  wanted: number,
  order: readonly string[] | undefined,
): { table: TableState; count: number; reshuffled: boolean } | null {
  let next = table;
  let count = 0;
  let reshuffled = false;
  while (count < wanted && next.dilemmaPile.length) {
    const action = {
      type: 'drawCard',
      from: 'dilemmaPile',
      to: 'dilemmaHand',
      counted: true,
      order: order ? [...order] : undefined,
    } as const;
    if (drawReshuffles(next, action)) reshuffled = true;
    const drawn = tableReducer(next, action);
    if (drawn === next) return null;
    next = drawn;
    count += 1;
  }
  return { table: next, count, reshuffled };
}

/** The different affiliations among the personnel of `of` on `table` (#2544): the count of a `perAffiliation` draw, which
 * the resolving panel shows too. */
export const affiliationsCounted = (of: CardSelector, triggerEntry: RecordEntry | undefined, table: TableState): number =>
  differentAffiliations(
    selectedCardsOf(of, triggerEntry, table).flatMap((id) => {
      const instance = findInstanceAnywhere(table, id)?.instance;
      return instance?.card?.type === 'personnel' ? [affiliationOf(instance)] : [];
    }),
  );

/**
 * The count of a `perUser` draw: the cards `ids` that pass its test, read on `start` where they were then. With
 * `distinctTitles` (#2697, Historical Monitor's "each different Temporal event"), one per card title, and never more
 * than `limit`.
 */
export function perUserCount(
  count: Extract<DrawCount, { kind: 'perUser' }>,
  start: TableState,
  table: TableState,
  ids: readonly string[],
): number {
  const cards = ids.flatMap((id) => {
    const card = (findInstanceAnywhere(start, id) ?? findInstanceAnywhere(table, id))?.instance.card;
    return card && downloadTakes(count, card) ? [card] : [];
  });
  const n = count.distinctTitles ? new Set(cards.map((c) => rowCardTitleOf(c))).size : cards.length;
  return count.limit === undefined ? n : Math.min(n, count.limit);
}

/**
 * The verb draw: the count of the instruction's `DrawCount` with the player's input, then the draw. Null when the input does
 * not fit the count (no number for an up-to count, a personnel the player does not command) or a move does not happen.
 * `wanted` is the count asked for, `picked` the personnel a cost count picked, for the instructions after it.
 */
export function runDraw(
  table: TableState,
  step: DrawInstruction,
  input: EffectStepInput,
  context: DrawContext,
): {
  table: TableState;
  count: number;
  wanted: number;
  picked?: CardInstance;
  personnel?: { personnel: string; personnelCost: number };
  noneChosen?: true;
  reshuffled?: boolean;
} | null {
  const count = step.count;
  let wanted: number;
  let picked = context.picked;
  let personnel: { personnel: string; personnelCost: number } | undefined;
  if (count.kind === 'upTo') {
    if (typeof input.count !== 'number' || !Number.isFinite(input.count)) return null;
    wanted = drawUpToCount(count.count, input.count, table.drawDeck.length);
  } else if (count.kind === 'personnelCost') {
    // A "may" (#2365): with no personnel chosen ("Choose none") the instruction draws nothing.
    if (step.may && input.personnelId === undefined) return { table, count: 0, wanted: 0, noneChosen: true };
    const chosen = (count.present ? presentPersonnelGroups(table, context.sourceId) : personnelCandidateGroups(table))
      .flatMap((g) => g.cards)
      .find((c) => c.id === input.personnelId);
    if (!chosen) return null;
    wanted = printedCost(chosen.card.card);
    // Jadzia Dax (#2916): "draw cards up to the cost of a personnel present", any number from 0 to that cost.
    if (count.upTo) {
      if (typeof input.count !== 'number' || !Number.isFinite(input.count)) return null;
      wanted = drawUpToCount(wanted, input.count, table.drawDeck.length);
    }
    picked = chosen.card;
    personnel = { personnel: chosen.name, personnelCost: printedCost(chosen.card.card) };
  } else {
    // A count per mission (#2148) reads the missions as the stage starts.
    const reader = count.kind === 'perMission' || (count.kind === 'fixed' && count.instead) ? tableViewOf(table) : undefined;
    wanted =
      count.kind === 'perPick' || count.kind === 'setAsideFromHand'
        ? // Bajoran Gratitude Festival (#2543): "then draw an equal number of cards"; Quantum Incursions (#2569) the same.
          (context.picks ?? 0)
        : count.kind === 'perAffiliation'
          ? // Common Cause (#2544): the different affiliations among the personnel of the selector, each read as play reads
            // it, a kept affiliation in place of the printed one (`affiliationOf`). Non-Aligned is an affiliation of its own:
            // "There are many affiliations in the game, including: … [NA] Non-Aligned" (How the Card Types Fit Together ›
            // Affiliations, p. 6).
            affiliationsCounted(count.of, context.triggerEntry, table)
          : count.kind === 'selectedCost'
            ? // Shri-tal (#2637): the printed costs of the cards of the selector, wherever they are as the stage starts (the
              // killed personnel in the discard pile).
              selectedCardsOf(count.of, context.triggerEntry, table).reduce(
                (sum, id) => sum + printedCost((findInstanceAnywhere(context.start, id) ?? findInstanceAnywhere(table, id))?.instance.card),
                0,
              )
            : count.kind === 'recordedCost'
              ? // Seven of Nine Part of the Greater Whole (#3052): the printed cost of the Drone the order's cost placed.
                (context.costBound?.(count.of) ?? 0)
              : count.kind === 'perSourceCard'
                ? // Rebuilding the Fleet (#2639): the cards of the source that pass the test as the stage started, before the
                  // take of the same stage moved them, capped at `limit`.
                  Math.min(
                    sourceCardsOf(context.start, count.source).filter((c) => downloadTakes(count, c.card)).length,
                    count.limit ?? Infinity,
                  )
                : count.kind === 'perUser'
                  ? // Building a Bridge (#2283): the cards of the selector that pass the test; Fajo's Menagerie (#2403) those the
                    // player commands in play as the draw runs.
                    perUserCount(count, context.start, table, selectedCardsOf(count.of, context.triggerEntry, table))
                  : (drawWanted(count, {
                      anyCompleted: context.anyCompleted,
                      picked: picked?.card,
                      // The trigger's played card (#2512), for an `andPlayed` draw.
                      played: eventPlayedCardOf(table, context.triggerEntry),
                      reader,
                      at: context.at,
                    }) ?? 0);
  }
  const drawn = step.from === 'dilemmaPile' ? drawDilemmas(table, wanted, input.order) : drawCards(table, wanted);
  if (!drawn) return null;
  return { ...drawn, wanted, ...(picked ? { picked } : {}), ...(personnel ? { personnel } : {}) };
}

/**
 * The record of a draw that leads its stage. A draw after the lead writes the tail's `drew` (or `drewDilemmas`) instead,
 * which every record carries (`EffectStepTail`).
 * `personnel`, `personnelCost`: the personnel whose printed cost set it (#1739), for These Are The Voyages.
 * `botNoEffect` (#2175): the bot's draw of "make each player draw" had no effect.
 * `noneChosen` (#2365): a "may" draw of a personnel's cost where the player chose no personnel.
 * `setAside` (#2569): the cards of the hand set aside before the draw, then put on top of the draw deck.
 */
export interface DrawRecord {
  step: 'draw';
  count: number;
  personnel?: string;
  personnelCost?: number;
  botNoEffect?: true;
  noneChosen?: true;
  setAside?: number;
}

/** The stage's run of a draw: the lead's record, or the tail's count of a draw after the lead. */
function runDrawStage(step: DrawInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  const { lead } = stage;
  let setAside = stage.setAside;
  // Quantum Incursions (#2569): any number of distinct cards of the hand, none included, set aside for the place after.
  if (step.count.kind === 'setAsideFromHand') {
    const ids = Array.isArray(input.ids) ? input.ids : [];
    if (!lead || new Set(ids).size !== ids.length || !ids.every((id) => stage.table.hand.some((c) => c.id === id))) return null;
    setAside = ids;
  }
  // A draw of dilemmas (#2657) follows the instruction whose picks it counts.
  if (step.from === 'dilemmaPile' && lead) return null;
  const picks = step.count.kind === 'setAsideFromHand' ? setAside.length : stage.removedCount;
  const { start, anyCompleted, picked, triggerEntry, at, sourceId, costBound } = stage;
  const drawn = runDraw(stage.table, step, input, { start, anyCompleted, picked, triggerEntry, picks, at, sourceId, costBound });
  if (!drawn) return null;
  const table = drawn.table;
  const next: StageRun = { ...stage, table, picked: drawn.picked, setAside };
  // "Make each player draw a card" (#2175, U.S.S. Oberth): the bot has no hand or draw deck, so its draw has no effect.
  const botNoEffect = step.eachPlayer && table.opponent === 'bot' ? { botNoEffect: true as const } : {};
  const noneChosen = drawn.noneChosen ? { noneChosen: true as const } : {};
  const aside = step.count.kind === 'setAsideFromHand' ? { setAside: setAside.length } : {};
  if (step.from === 'dilemmaPile')
    return {
      ...next,
      tail: {
        ...stage.tail,
        drewDilemmas: (stage.tail.drewDilemmas ?? 0) + drawn.count,
        ...(drawn.reshuffled ? { dilemmaPileShuffled: true as const } : {}),
      },
    };
  if (lead)
    return { ...next, record: { step: 'draw', count: drawn.count, ...(drawn.personnel ?? {}), ...botNoEffect, ...noneChosen, ...aside } };
  // A draw after a pick (#1746) names no draw when the pick failed its test.
  // A draw of the picked card's cost (#2547) names none when no card was picked or it cost 0.
  // A draw of as many as the removal took (#2543) names none when it took none.
  // A draw of the cards a source held (#2639) names none when it counted none.
  if (
    (step.count.kind !== 'ifPicked' &&
      step.count.kind !== 'pickedCost' &&
      step.count.kind !== 'perPick' &&
      step.count.kind !== 'perSourceCard') ||
    drawn.wanted > 0
  )
    return { ...next, tail: { ...stage.tail, drew: drawn.count } };
  return next;
}

/** The prompt of a stage that a draw leads. */
function drawPrompt(
  step: DrawInstruction,
  { table, game, send, pendingOrder, pendingTrigger, anyMissionCompleted }: PromptContext,
): ResolveStep {
  // Quantum Incursions (#2569): any number of cards of the hand, in the order they go on top of the deck.
  if (step.count.kind === 'setAsideFromHand')
    return {
      step: 'orderCost',
      task: 'Set aside any number of cards from your hand, draw as many, then put them on top of your deck: the first you choose goes on top',
      action: 'Set aside',
      count: table.hand.length,
      upTo: true,
      cards: table.hand,
      onPay: (ids) => send({ ids }),
    };
  if (step.count.kind === 'upTo')
    return { step: 'drawUpTo', max: step.count.count, deck: table.drawDeck.length, onDraw: (count) => send({ count }) };
  if (step.count.kind === 'personnelCost')
    return {
      step: 'draw',
      // Jadzia Dax (#2916): a personnel present with the trigger's source, and up to its cost.
      groups: step.count.present ? presentPersonnelGroups(table, pendingTrigger?.target.source) : personnelCandidateGroups(table),
      ...(step.may ? { may: true as const } : {}),
      ...(step.count.upTo ? { upTo: true as const, deck: table.drawDeck.length } : {}),
      onDraw: (personnelId, count) => send({ ...(personnelId ? { personnelId } : {}), ...(count !== undefined ? { count } : {}) }),
    };
  return {
    step: 'draw',
    groups: [],
    fixed:
      step.count.kind === 'recordedCost'
        ? // Seven of Nine Part of the Greater Whole (#3052): the printed cost of the Drone the order's cost placed.
          (() => {
            const used = pendingOrder ? game.log[pendingOrder.entry] : undefined;
            return used?.kind === 'orderUsed' ? costRecordBound(used.cost, step.count.of) : 0;
          })()
        : step.count.kind === 'perAffiliation'
          ? affiliationsCounted(step.count.of, pendingTrigger ? game.log[pendingTrigger.entry] : undefined, table)
          : step.count.kind === 'perUser'
            ? // Historical Monitor (#2697): the different Temporal events the player commands, at most four.
              perUserCount(
                step.count,
                table,
                table,
                selectedCardsOf(step.count.of, pendingTrigger ? game.log[pendingTrigger.entry] : undefined, table),
              )
            : (drawWanted(step.count, {
                anyCompleted: anyMissionCompleted,
                // One for each mission (#2875): the count the draw itself reads.
                ...(step.count.kind === 'perMission' ? { reader: tableViewOf(table) } : {}),
              }) ?? 0),
    onDraw: () => send({}),
  };
}

/** The log clauses of a draw's record. `event` names the resolving event whose stage it is (#1863). */
function drawClauses(s: DrawRecord, event?: string): string[] {
  const personnel =
    typeof s.personnel === 'string' && s.personnel && isIndex(s.personnelCost) ? `${s.personnel} cost ${s.personnelCost}` : '';
  const why = event ? ` (${event}${personnel ? `, ${personnel}` : ''})` : personnel ? ` (${personnel})` : '';
  // "Choose none" of a "may" draw (#2365).
  if (s.noneChosen === true) return [`chose no card${why}`];
  // Quantum Incursions (#2569): the set-aside cards are counted, as a draw names none.
  if (isIndex(s.setAside))
    return s.setAside
      ? [
          `set aside ${cardsCountText(s.setAside)}`,
          `drew ${cardsCountText(s.count)}`,
          `put the ${s.setAside === 1 ? 'card' : 'cards'} set aside on top of the draw deck`,
        ]
      : ['set aside no card'];
  return [`drew ${cardsCountText(s.count)}${why}`, ...(s.botNoEffect === true ? ["the bot's draw has no effect"] : [])];
}

/** The game half of `draw`. */
export const drawRunner: InstructionRunner<DrawInstruction, DrawRecord> = {
  recordName: () => 'draw',
  // A count the draw reads itself needs no panel when a trigger's stage leads with it.
  leadsWithoutInput: (step) =>
    step.count.kind === 'fixed' ||
    step.count.kind === 'perMission' ||
    step.count.kind === 'perUser' ||
    step.count.kind === 'perAffiliation' ||
    step.count.kind === 'selectedCost' ||
    step.count.kind === 'perSourceCard',
  run: runDrawStage,
  prompt: drawPrompt,
  // A draw of dilemmas (#2657) that reaches a face-up dilemma shuffles the pile: the order covers the pile and the drawn
  // dilemmas, as a return of some of them joins the pile first. An action that holds its order keeps it.
  roll: (step, table, action) =>
    step.from === 'dilemmaPile' && !action.order
      ? { ...action, order: shuffledIds([...table.dilemmaPile, ...table.dilemmaHand]) }
      : undefined,
  // The order of a draw of dilemmas is the stage's, so it ends the stage's rolls.
  rollEnds: (step) => step.from === 'dilemmaPile',
  records: {
    draw: {
      isValid: (s) => isIndex(s.count) && (s.setAside === undefined || isIndex(s.setAside)),
      clauses: drawClauses,
    },
  },
};
