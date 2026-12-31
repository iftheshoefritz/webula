// The game half of the instruction kind `examine` (#3225, #3167): its run, its prompt, and its records with the records'
// checks and log text. Its data half is `src/lib/instructions/examine.ts`.
//
// The verb examine of the shared interpreter (#2307), on the show primitive (`game/show.ts`): the cards of its selector
// (`ExamineOf`) shown to the player alone. The record keeps the shape each selector wrote before the verb, so a saved
// game's log, its events and its replays read the same: `examine` (the top of the draw deck, the cards taken named, the
// rest counted), `examineStack` (the dilemma stack) and `examineUnchosen` (the unchosen dilemmas), each a count that
// names no dilemma (#1561). A selector with no record shape is not modelled yet, and its stage is refused. An attempt
// ability's examine of the top dilemma records on its `attemptAbilityUsed` entry (`examinedTop`, `game/uses.ts`).
// `shownEventsOf` (`gameEvents.ts`) reads these records back as the events `cardsExamined` and `cardsRevealed`. The show
// helpers that other kinds and modules read, such as `examinedByAbility`, stay in `game/examine.ts`.

import {
  examineCount,
  examineTakeMax,
  examineTakeMin,
  examineTakes,
  examineOf,
  examinesDrawDeck,
  type ExamineDrawDeckInstruction,
  type ExamineInPlaceInstruction,
  type ExamineInstruction,
} from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { costFactsOf } from '../../costFacts';
import { tableReducer, type CardInstance, type TableState } from '../../tableReducer';
import { cardsCountText, cardsText } from '../../logWords';
import { isIndex, isNames, type RecordEntry } from '../record/entries';
import { cardName } from '../record/entryFor';
import { abilityCardOf, costRecordDiscardedCost, unchosenCandidatesOf } from '../pending';
import { shownCardsOf, shownCountOf, showCards } from '../show';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The examine of the top of the draw deck (#1809): the names of the cards it took into hand, and how many it
 * placed on the bottom. An examine that puts cards back on top (#2017) records how many, `top`; an older record
 * has none.
 * `dilemmaPile` (#2567): the end of the dilemma pile examined instead of the top of the draw deck; no card taken.
 * `removed` (#2619, Cryptic Revelation): the cards it removed from the game, by name. `revealed` (#2619, You Could Be
 * Invaluable): a reveal instead of an examine, every card shown named, the top first.
 */
export interface ExamineDrawDeckRecord {
  step: 'examine';
  taken: string[];
  bottom: number;
  top?: number;
  dilemmaPile?: 'top' | 'bottom';
  // The cards not taken are shuffled into the draw deck (Areel Shaw), and the bottom examined too (Hikaru Sulu, #3089).
  shuffledIn?: true;
  andBottom?: true;
  removed?: string[];
  revealed?: string[];
}

/**
 * How many unchosen dilemmas an examine of them showed (#2177, the verb examine of #2307): a count, never a name, as
 * a bot's entry gives.
 */
export interface ExamineUnchosenRecord {
  step: 'examineUnchosen';
  count: number;
}

/** How many cards of the dilemma stack an examine of it showed (#2187, #2307): a count, never a name. */
export interface ExamineStackRecord {
  step: 'examineStack';
  count: number;
}

/** The records of the stages an examine leads. */
export type ExamineRecord = ExamineDrawDeckRecord | ExamineUnchosenRecord | ExamineStackRecord;

/** The name a record gives an examine stage: the shape its selector wrote before the verb. */
export const examineRecordName = (step: ExamineInstruction): ExamineRecord['step'] => {
  const of = examineOf(step);
  return of.kind === 'unchosenDilemmas' ? 'examineUnchosen' : of.kind === 'dilemmaStack' ? 'examineStack' : 'examine';
};

/**
 * Runs an examine that moves nothing (`ExamineInPlaceInstruction`): the cards of its selector, shown to the player; the record
 * counts them. `used` is the trigger entry of a trigger's stage. `discardedCost` is the count of a `discardedCost` top of
 * the dilemma pile (#2604, Improved Scenery), whose record is Tampering With Time's examine of the pile (#2567), the
 * cards put back on top as they were. Null for a selector with no record shape.
 */
export function runExamineInPlace(
  table: TableState,
  used: RecordEntry | undefined,
  step: ExamineInPlaceInstruction,
  discardedCost = 0,
): { table: TableState; record: ExamineRecord } | null {
  if (step.of.kind === 'unchosenDilemmas' && used?.kind !== 'triggerUsed') return null;
  if (step.of.kind === 'hand' || (step.of.kind === 'dilemmaStack' && step.of.top)) return null;
  const ran = showCards(
    table,
    shownCardsOf(table, step.of, { used, discardedCost }).map((c) => c.id),
    'player',
  );
  if (!ran) return null;
  const count = ran.shown.ids.length;
  return {
    table: ran.table,
    record:
      step.of.kind === 'unchosenDilemmas'
        ? { step: 'examineUnchosen', count }
        : step.of.kind === 'dilemmaPileTop'
          ? { step: 'examine', taken: [], bottom: 0, top: count, dilemmaPile: 'top' }
          : { step: 'examineStack', count },
  };
}

/**
 * Runs an examine of the top of the draw deck (#1809): the cards taken into hand, the rest to the bottom or the top in
 * the player's order (`input.take`, `input.bottom`, `input.top`). Null when the input does not fit. A `'bottomOrdered'`
 * examine takes no `top`, a `'topOrdered'` one no `bottom` (#2017).
 */
/**
 * The cards an examine of the top of the draw deck shows (#1809), or of one end of the dilemma pile (#2567): with
 * fewer cards there, those there are (`examineCount`). The bottom's are in pile order, the very bottom card last.
 */
export function examinedCardsOf(table: TableState, step: ExamineDrawDeckInstruction): CardInstance[] {
  if (!step.dilemmaPile) {
    const top = shownCardsOf(table, { kind: 'drawDeckTop' }, { count: examineCount(step, table.drawDeck.length) });
    if (!step.andBottom) return top;
    // Hikaru Sulu Senior Helmsman (#3089): the bottom cards that are not among the top ones.
    return [...top, ...table.drawDeck.slice(Math.max(top.length, table.drawDeck.length - step.andBottom))];
  }
  const n = examineCount(step, table.dilemmaPile.length);
  return step.dilemmaPile === 'top' ? table.dilemmaPile.slice(0, n) : table.dilemmaPile.slice(table.dilemmaPile.length - n);
}

/**
 * The examine with its count read now (#3051): a `countOf` replaces `count`, read with the ability's card `sourceId`
 * (`shownCountOf`). Any other examine as it is.
 */
export const withExamineCount = (
  table: TableState,
  step: ExamineDrawDeckInstruction,
  sourceId: string | undefined,
): ExamineDrawDeckInstruction => (step.countOf ? { ...step, count: shownCountOf(table, step.countOf, { sourceId }) } : step);

/**
 * Runs an examine of one end of the dilemma pile (#2567): the examined cards back on the pile, `input.top` on its top
 * in order (the first goes on top) and `input.bottom` on its bottom in order (the last goes to the very bottom), every
 * examined card in one of the two. The record counts them and names no dilemma (#1561). Null when the input does not fit.
 */
function runDilemmaPileExamine(
  table: TableState,
  step: ExamineDrawDeckInstruction,
  input: EffectStepInput,
): { table: TableState; record: ExamineRecord } | null {
  const toTop = input.top ?? [];
  const toBottom = input.bottom ?? [];
  if (!Array.isArray(toTop) || !Array.isArray(toBottom) || (input.take ?? []).length) return null;
  const examined = examinedCardsOf(table, step);
  const ids = [...toTop, ...toBottom];
  if (new Set(ids).size !== ids.length || ids.length !== examined.length || !examined.every((c) => ids.includes(c.id))) return null;
  const shown = showCards(table, ids, 'player');
  if (!shown) return null;
  const byId = new Map(examined.map((c) => [c.id, c]));
  const rest = shown.table.dilemmaPile.filter((c) => !byId.has(c.id));
  const pile = [...toTop.map((id) => byId.get(id)!), ...rest, ...toBottom.map((id) => byId.get(id)!)];
  return {
    table: { ...shown.table, dilemmaPile: pile },
    record: { step: 'examine', taken: [], top: toTop.length, bottom: toBottom.length, dilemmaPile: step.dilemmaPile! },
  };
}

export function runDrawDeckExamine(
  table: TableState,
  step: ExamineDrawDeckInstruction,
  input: EffectStepInput,
): { table: TableState; record: ExamineRecord } | null {
  if (step.dilemmaPile) return runDilemmaPileExamine(table, step, input);
  const toTop = input.top ?? [];
  const toBottom = input.bottom ?? (step.rest === 'bottomOrdered' ? undefined : []);
  const removed = input.removed ?? [];
  if (!Array.isArray(input.take) || !Array.isArray(toBottom) || !Array.isArray(toTop) || !Array.isArray(removed)) return null;
  if (step.rest === 'bottomOrdered' && toTop.length) return null;
  if ((step.rest === 'topOrdered' || step.rest === 'shuffled') && toBottom.length) return null;
  const top = examinedCardsOf(table, step);
  const ids = [...input.take, ...toTop, ...toBottom, ...removed];
  if (new Set(ids).size !== ids.length || ids.length !== top.length || !top.every((c) => ids.includes(c.id))) return null;
  // Cryptic Revelation (#2619): the cards not taken fill the places of `restEach` in the card's order, one each.
  if (step.restEach) {
    const places = step.restEach.slice(0, top.length - input.take.length);
    const each = (place: 'bottom' | 'removed') => places.filter((p) => p === place).length;
    if (top.length - input.take.length > step.restEach.length || toBottom.length !== each('bottom') || removed.length !== each('removed'))
      return null;
  } else if (removed.length) return null;
  const examined = top.map((c) => c.card);
  const max = examineTakeMax(step, costFactsOf(table, []), examined.length);
  if (input.take.length > max || input.take.length < examineTakeMin(step, examined, max)) return null;
  const byId = new Map(top.map((c) => [c.id, c]));
  if (!input.take.every((id) => examineTakes(step, byId.get(id)!.card))) return null;
  const shown = showCards(table, ids, step.reveal ? 'allPlayers' : 'player');
  if (!shown) return null;
  // The player's places afterwards: a move to the top within the draw deck reorders it, so the last of `top` goes first
  // and its first ends on top.
  const taken = input.take.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'hand' }), shown.table);
  const onTop = [...toTop]
    .reverse()
    .reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'top' }), taken);
  const onBottom = toBottom.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'bottom' }), onTop);
  // Removed from the game (#2619): to the discard pile, flagged, as `removeFromGame` keeps such a card.
  const next = removed.length
    ? tableReducer(
        removed.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), onBottom),
        { type: 'setRemovedFromGame', ids: [...removed], removedFromGame: true },
      )
    : onBottom;
  return {
    table: next,
    record: {
      step: 'examine',
      taken: input.take.map((id) => cardName(table, id)),
      bottom: toBottom.length,
      ...(step.rest === 'shuffled' ? { shuffledIn: true as const } : {}),
      ...(step.andBottom ? { andBottom: true as const } : {}),
      ...(step.rest === 'bottomOrdered' ? {} : { top: toTop.length }),
      ...(step.restEach ? { removed: removed.map((id) => cardName(table, id)) } : {}),
      // A reveal (#2619) names every card it showed, the top first.
      ...(step.reveal ? { revealed: top.map((c) => cardName(table, c.id)) } : {}),
    },
  };
}

/** The stage's run of an examine, which leads its stage. */
function runExamineStage(step: ExamineInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  if (!examinesDrawDeck(step)) {
    // The verb examine on a dilemma selector (#2307): Math is Just Another Language's dilemma stack (#2187), Cold
    // Calculations' unchosen dilemmas (#2177). Nothing moves, and the record counts the cards shown.
    // Improved Scenery's top of the dilemma pile (#2604): as many as the printed cost of the card its cost discarded.
    if (!stage.lead) return null;
    const subject = stage.subject;
    const orderUsed = subject.kind === 'order' ? stage.state.log[subject.pending.entry] : undefined;
    const ran = runExamineInPlace(
      stage.table,
      subject.kind === 'trigger' ? stage.state.log[subject.pending.entry] : undefined,
      step,
      orderUsed?.kind === 'orderUsed' ? costRecordDiscardedCost(orderUsed.cost) : 0,
    );
    if (!ran) return null;
    // In place, as `runStage` did before the move, so the stage's lazy facts (`at`, `sourceId`) stay unread.
    return Object.assign(stage, { table: ran.table, record: ran.record });
  }
  // The verb examine on the top of the draw deck (#1809), with a count read now (#3051). It leads its stage, as every
  // instruction below the guard of `runStage` did before the move.
  if (!stage.lead) return null;
  const ran = runDrawDeckExamine(stage.table, withExamineCount(stage.table, step, abilityCardOf(stage.subject)), input);
  if (!ran) return null;
  return Object.assign(stage, { table: ran.table, record: ran.record });
}

/** The prompt of a stage that an examine leads. */
function examinePrompt(
  step: ExamineInstruction,
  { table, game, send, pendingOrder, pendingTrigger }: PromptContext,
): ResolveStep | undefined {
  // The verb examine on a dilemma selector (#2307): the cards shown and left where they are. Math is Just Another
  // Language's dilemma stack (#2187), Cold Calculations' unchosen dilemmas (#2177).
  if (!examinesDrawDeck(step)) {
    if (step.of.kind === 'dilemmaStack')
      return { step: 'examineDilemmas', cards: shownCardsOf(table, step.of), stack: true, onContinue: () => send({}) };
    // Improved Scenery (#2604): the top of the bot's dilemma pile, as many as the cost of the card its cost discarded.
    if (step.of.kind === 'dilemmaPileTop') {
      const used = pendingOrder ? game.log[pendingOrder.entry] : undefined;
      const discardedCost = used?.kind === 'orderUsed' ? costRecordDiscardedCost(used.cost) : 0;
      return {
        step: 'examineDilemmas',
        cards: shownCardsOf(table, step.of, { discardedCost }),
        pileTop: true,
        onContinue: () => send({}),
      };
    }
    if (step.of.kind !== 'unchosenDilemmas' || !pendingTrigger) return undefined;
    return { step: 'examineDilemmas', cards: unchosenCandidatesOf(game, pendingTrigger), onContinue: () => send({}) };
  }
  // The examine of #1809: the top of the draw deck, which stays there until the button. A count read now (#3051)
  // reads the order's or the trigger's card.
  const examined = examinedCardsOf(table, withExamineCount(table, step, pendingOrder ? pendingOrder.id : pendingTrigger?.target.source));
  const max = examineTakeMax(step, costFactsOf(table, []), examined.length);
  // An examine that puts the cards back (#2017) has a panel of its own. One that takes and puts the rest on top
  // (#2439, Cardassian Protectorate) shares the take's panel, the rest ordered for the top.
  if (step.rest === 'topOrBottom' || (step.rest === 'topOrdered' && max === 0))
    return {
      step: 'examineReplace',
      examined,
      rest: step.rest,
      ...(step.andBottom ? { andBottom: true as const } : {}),
      ...(step.dilemmaPile ? { dilemmaPile: step.dilemmaPile } : {}),
      onApply: (top: string[], bottom: string[]) => send({ take: [], top, bottom }),
    };
  return {
    step: 'examineTake',
    examined,
    min: examineTakeMin(
      step,
      examined.map((c) => c.card),
      max,
    ),
    max,
    takes: (c: CardInstance) => examineTakes(step, c.card),
    ...(step.testText ? { testText: step.testText } : {}),
    ...(step.rest === 'topOrdered' ? { toTop: true as const } : {}),
    ...(step.rest === 'shuffled' ? { shuffled: true as const } : {}),
    ...(step.reveal ? { reveal: true as const } : {}),
    ...(step.restEach ? { restEach: step.restEach } : {}),
    onApply: (take: string[], rest: string[]) => {
      // Cryptic Revelation (#2619): the rest in the panel's order fill the places of `restEach`, one each.
      const each = step.restEach;
      if (each)
        return send({
          take,
          bottom: rest.filter((_, i) => each[i] === 'bottom'),
          removed: rest.filter((_, i) => each[i] === 'removed'),
        });
      send(step.rest === 'topOrdered' || step.rest === 'shuffled' ? { take, top: rest } : { take, bottom: rest });
    },
  };
}

// An examine that puts the cards back (#2017): "examined 2 cards, put 2 back on top", "examined 1 card, placed it on
// the bottom", "examined no card".
function examineReplaceClauses(examined: number, top: number, bottom: number, taken: string[] = []): string[] {
  const back = (n: number) => (examined === 1 ? 'it' : `${n}`);
  return [
    `examined ${examined ? cardsCountText(examined) : 'no card'}`,
    // A take before the rest goes back on top (#2439, Cardassian Protectorate).
    ...(taken.length ? [`took ${cardsText(taken)} into hand`] : []),
    ...(top ? [`put ${back(top)} back on top`] : []),
    ...(bottom ? [`placed ${back(bottom)} on the bottom`] : []),
  ];
}

/** The log clauses of an examine of the top of the draw deck, or of one end of the dilemma pile. */
function examineClauses(s: ExamineDrawDeckRecord): string[] {
  // Tampering With Time (#2567): the bot's dilemmas counted, never named (#1561).
  if (s.dilemmaPile)
    return [
      `examined the ${s.dilemmaPile} ${cardsCountText((s.top ?? 0) + s.bottom)} of the dilemma pile`,
      ...(s.top ? [`put ${s.top} on top`] : []),
      ...(s.bottom ? [`placed ${s.bottom} on the bottom`] : []),
    ];
  // Areel Shaw (#3089): the rest shuffled into the deck, which the shuffle's own clause says.
  if (s.shuffledIn && isIndex(s.top))
    return [`examined ${cardsCountText(s.taken.length + s.top)}`, `took ${s.taken.length ? cardsText(s.taken) : 'no card'} into hand`];
  // Hikaru Sulu (#3089): "examined 4 cards of the top and the bottom of the draw deck".
  if (s.andBottom && isIndex(s.top))
    return [`examined ${cardsCountText(s.top)} of the top and the bottom of the draw deck`, `put ${s.top} on top`];
  if (isIndex(s.top)) return examineReplaceClauses(s.taken.length + s.top + s.bottom, s.top, s.bottom, s.taken);
  // You Could Be Invaluable (#2619): "revealed A, B, C and D", then the take. Cryptic Revelation (#2619): "removed C
  // from the game".
  return [
    ...(isNames(s.revealed) ? [`revealed ${s.revealed.length ? cardsText(s.revealed) : 'no card'}`] : []),
    `took ${s.taken.length ? cardsText(s.taken) : 'no card'}, placed ${s.bottom} on the bottom`,
    ...(isNames(s.removed) && s.removed.length ? [`removed ${cardsText(s.removed)} from the game`] : []),
  ];
}

/** The game half of `examine`. */
export const examineRunner: InstructionRunner<ExamineInstruction, ExamineRecord> = {
  recordName: examineRecordName,
  // Every examine waits for the player: a pick of the draw deck's cards, or a Continue after the dilemmas shown.
  leadsWithoutInput: () => false,
  run: runExamineStage,
  prompt: examinePrompt,
  records: {
    examine: {
      isValid: (s) =>
        isIndex(s.bottom) &&
        isNames(s.taken) &&
        (s.top === undefined || isIndex(s.top)) &&
        (s.dilemmaPile === undefined || s.dilemmaPile === 'top' || s.dilemmaPile === 'bottom') &&
        (s.shuffledIn === undefined || s.shuffledIn === true) &&
        (s.andBottom === undefined || s.andBottom === true) &&
        (s.removed === undefined || isNames(s.removed)) &&
        (s.revealed === undefined || isNames(s.revealed)),
      clauses: examineClauses,
    },
    examineUnchosen: {
      isValid: (s) => isIndex(s.count),
      clauses: (s) => [`examined ${s.count === 1 ? 'the unchosen dilemma' : `${s.count} unchosen dilemmas`}`],
    },
    examineStack: {
      isValid: (s) => isIndex(s.count),
      clauses: (s) => [`examined the dilemma stack (${s.count === 1 ? '1 dilemma' : `${s.count} dilemmas`})`],
    },
  },
};
