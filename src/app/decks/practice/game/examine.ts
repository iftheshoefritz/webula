// The verbs examine and reveal of the shared interpreter (#2307), each on the show primitive (`game/show.ts`): examine
// shows the cards of its selector (`ExamineOf`) to the player alone, reveal to all players. Each owns its record, the
// log line `gameLogText.ts` prints from it, and its panel (`useEffectStages.ts`).
//
// The record keeps the shape each selector wrote before the verbs, so a saved game's log, its events and its replays
// read the same: `examine` (the top of the draw deck, the cards taken named, the rest counted), `examineStack` (the
// dilemma stack) and `examineUnchosen` (the unchosen dilemmas), each a count that names no dilemma (#1561), and
// `revealHand` (the hand, named: a reveal shows them to all), and `revealDilemmas` (#2308, Joachim's top of the dilemma
// pile, named, with the cards the `removeFromGame` after it removed "this way"). A selector with no record shape is not modelled yet, and
// its stage is refused. An attempt ability's examine of the top dilemma records on its `attemptAbilityUsed` entry
// (`examinedTop`, `game/uses.ts`). `shownEventsOf` (`gameEvents.ts`) reads these records back as the events
// `cardsExamined` and `cardsRevealed`.

import {
  downloadTakes,
  examineCount,
  examineTakeMax,
  examineTakeMin,
  examineTakes,
  examineOf,
  type Instruction,
  type ExamineDrawDeckInstruction,
  type ExamineInPlaceInstruction,
  type ExamineInstruction,
  type RemoveFromGameInstruction,
  type RevealInstruction,
} from '../../../../lib/effectSteps';
import type { AttemptExamineStep } from '../../../../lib/attemptAbilities';
import { printedCost } from '../../../../lib/playCost';
import { textRequiresSkill } from '../../../../lib/dilemmaBot/pile/requiresSkill';
import { costFactsOf } from '../costFacts';
import { withCopyBeneathPlanetMission } from '../orders';
import { facedDilemmaOf, tableReducer, type CardInstance, type TableState } from '../tableReducer';
import type { EffectRecordStepName, EffectStepRecord, RecordEntry } from './record/entries';
import { cardName } from './record/entryFor';
import { shownCardsOf, shownCountOf, showCards } from './show';
import type { EffectStepInput } from './state';
import { toDiscardPile } from './toDiscardPile';

/** The name a record gives an examine stage: the shape its selector wrote before the verb. */
export const examineRecordName = (step: ExamineInstruction): EffectRecordStepName => {
  const of = examineOf(step);
  return of.kind === 'unchosenDilemmas' ? 'examineUnchosen' : of.kind === 'dilemmaStack' ? 'examineStack' : 'examine';
};

/** The name a record gives a reveal stage. */
export const revealRecordName = (step: RevealInstruction): EffectRecordStepName =>
  step.of.kind === 'dilemmaPileTop' ? 'revealDilemmas' : step.of.kind === 'drawDeckTop' ? 'revealTop' : 'revealHand';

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
): { table: TableState; record: EffectStepRecord } | null {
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
): { table: TableState; record: EffectStepRecord } | null {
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
): { table: TableState; record: EffectStepRecord } | null {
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

/**
 * Runs a reveal: the cards of its selector, shown to all players and named in the record. The solo table has no
 * opponent to see them, so the log names them (#2175, Briori Sector). The top of the dilemma pile (#2308, Joachim)
 * records `revealDilemmas`, whose `removed` the `removeFromGame` of the cards revealed this way fills. Null for a selector
 * with no record shape.
 */
export function runReveal(
  table: TableState,
  step: RevealInstruction,
  input: EffectStepInput = {},
): { table: TableState; record: EffectStepRecord } | null {
  if (step.byCoreEventCost || step.takeEach || step.discardEach) return runRevealAndTake(table, step, input);
  if (step.of.kind !== 'hand' && step.of.kind !== 'dilemmaPileTop' && step.of.kind !== 'drawDeckTop') return null;
  const ran = showCards(
    table,
    shownCardsOf(table, step.of).map((c) => c.id),
    'allPlayers',
  );
  if (!ran) return null;
  const cards = ran.shown.ids.map((id) => cardName(table, id));
  return {
    table: ran.table,
    // The top of the draw deck (#2874): "If you are not told where to place the card afterward, return it to where it
    // came from" (Glossary › reveal, p. 19), so it stays on top.
    record:
      step.of.kind === 'hand'
        ? { step: 'revealHand', cards }
        : step.of.kind === 'drawDeckTop'
          ? { step: 'revealTop', cards }
          : { step: 'revealDilemmas', cards, removed: [] },
  };
}

/** The events of the core a `byCoreEventCost` reveal picks among (#2875). */
export const coreEventsOf = (table: TableState): CardInstance[] =>
  table.core.filter((c) => !c.notInPlay && c.card?.type?.toLowerCase() === 'event');

/**
 * Runs a reveal of the top of the draw deck by the cost of an event of the core, and its take (#2875, B'Etor Ambitious
 * Renegade): the player picks one event (`input.ids`), none only while the core holds none, and each revealed card of the
 * test goes to the hand. The rest stay on top "in the same order". A deck with fewer cards is revealed whole: "you must
 * perform as much as you can" (Glossary › actions › Effects, p. 15). Null when the pick does not fit.
 */
function runRevealAndTake(
  table: TableState,
  step: RevealInstruction,
  input: EffectStepInput,
): { table: TableState; record: EffectStepRecord } | null {
  if (step.of.kind !== 'drawDeckTop') return null;
  let count = step.of.count ?? 0;
  let event: CardInstance | undefined;
  if (step.byCoreEventCost) {
    const events = coreEventsOf(table);
    const ids = input.ids ?? [];
    if (!Array.isArray(ids) || ids.length !== Math.min(1, events.length)) return null;
    event = events.find((c) => c.id === ids[0]);
    if (ids.length && !event) return null;
    count = Number(event?.card?.cost) || 0;
  }
  const cards = shownCardsOf(table, step.of, { count });
  const ran = showCards(
    table,
    cards.map((c) => c.id),
    'allPlayers',
  );
  if (!ran) return null;
  const { takeEach, discardEach } = step;
  const taken = takeEach ? cards.filter((c) => downloadTakes(takeEach, c.card)) : [];
  // Edward Jellico Brusque Martinet (#3053): each revealed card of the test to the discard pile.
  const discarded = discardEach ? cards.filter((c) => downloadTakes(discardEach, c.card)) : [];
  const took = taken.reduce<TableState>((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'hand' }), ran.table);
  return {
    table: discarded.length
      ? toDiscardPile(
          took,
          discarded.map((c) => c.id),
        )
      : took,
    record: {
      step: 'revealTop',
      cards: cards.map((c) => cardName(table, c.id)),
      ...(event ? { byCostOf: cardName(table, event.id) } : {}),
      ...(takeEach ? { taken: taken.map((c) => cardName(table, c.id)) } : {}),
      ...(discardEach ? { discarded: discarded.map((c) => cardName(table, c.id)) } : {}),
    },
  };
}

/**
 * The cards a `removeFromGame` of the cards revealed this way removes (#2308): those of `revealed` its filter keeps, a
 * copy beneath a planet mission (Joachim), or (#3090, Helen Noel) a printed cost of at least `costAtLeast` and no
 * required skill. The others stay where they were revealed: "after you reveal a card, it returns to the location it was
 * revealed from" (Glossary › reveal, p. 19).
 */
export const removedThisWay = (table: TableState, revealed: CardInstance[], step: RemoveFromGameInstruction): CardInstance[] => {
  const of = step.of;
  if (of.kind !== 'revealedThisWay') return [];
  if ('withCopyBeneath' in of) return withCopyBeneathPlanetMission(table, revealed);
  return revealed.filter((c) => printedCost(c.card) >= of.costAtLeast && !textRequiresSkill(c.card));
};

/**
 * What a stage's reveal shows and what its removal of the cards revealed this way takes, read before the stage runs
 * (#2308, Joachim): for the panel, and for the order of the dilemma pile's shuffle after them (`withShuffleOrders`).
 */
export function revealedThisWayOf(table: TableState, steps: readonly Instruction[]): { revealed: CardInstance[]; removed: CardInstance[] } {
  const reveal = steps.find((s): s is RevealInstruction => s.kind === 'reveal');
  const revealed = reveal ? shownCardsOf(table, reveal.of) : [];
  const removal = steps.find((s): s is RemoveFromGameInstruction => s.kind === 'removeFromGame' && s.of.kind === 'revealedThisWay');
  return { revealed, removed: removal ? removedThisWay(table, revealed, removal) : [] };
}

/**
 * The bottom card of the dilemma stack an examine of it may show while a dilemma is faced (#2618, Triquadric
 * Algorithms): a face-down card other than the faced one, else none.
 */
export function examinableBottomDilemmaOf(table: TableState): CardInstance | undefined {
  const faced = facedDilemmaOf(table);
  const bottom = table.dilemmaStack[table.dilemmaStack.length - 1];
  return faced && bottom && bottom.id !== faced.id && bottom.face === 'down' ? bottom : undefined;
}

/**
 * The card an attempt ability's examine shows: the top card of the dilemma stack (#2194), or its bottom card while a
 * dilemma is faced (#2618, `examinableBottomDilemmaOf`).
 */
export function examinedByAbility(table: TableState, step: AttemptExamineStep): CardInstance | undefined {
  if (step.of.kind !== 'dilemmaStack' || (!step.of.top && !step.of.bottom)) return undefined;
  const card = step.of.top ? table.dilemmaStack[0] : examinableBottomDilemmaOf(table);
  if (!card) return undefined;
  const ran = showCards(table, [card.id], 'player');
  return ran?.shown.ids.length ? card : undefined;
}
