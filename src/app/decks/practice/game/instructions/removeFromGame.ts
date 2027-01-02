// The game half of the instruction kind `removeFromGame` (#3223, #3167): its run, its prompt, its record with the record's
// check and log text, and the roll of a random removal. Its data half is `src/lib/instructions/removeFromGame.ts`; the
// move primitive is `../removeFromGame.ts`.
//
// The records keep the shapes the one-card kind `removeDilemma` wrote, so a saved game's log and its replays read the
// same: `remove` with the picked dilemma by name (Borg Nanoprobes), `remove` with the top of the dilemma pile by name
// (Rayva Bureaucratic Ally), and the `removed` of the reveal's `revealDilemmas` record for the cards revealed this way
// (Joachim Sensible Challenger). A card of a source removed at random (#2689, Warrior's Resolve) records `remove` with
// `fromDiscard` and `atRandom`, each card of a source that passes a test (#2639, Cultist Attack) with `fromDiscard` and
// `each`. The resolving event's own removal (#2545) records `remove` with `thisEvent`, and its
// entry's `removed` says the event left the game. A trigger's own card (#2457) records `remove` with `ownCard`, and the personnel a trigger's use named (#3276) with
// `eventSubject`. `removedFromGameEventsOf` (`gameEvents.ts`) reads them back as `removedFromGame`, never
// `discarded`.

import { cardSourceText, downloadTakes, type RemoveFromGameInstruction } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { inPlayPlaceOf, removableDilemmasOf } from '../../orders';
import { type CardInstance, findInstanceAnywhere, type TableState } from '../../tableReducer';
import { cardsText } from '../../logWords';
import { removedThisWay } from '../examine';
import { finishResolving } from '../resolve';
import { isNames, type RecordEntry } from '../record/entries';
import { cardName } from '../record/entryFor';
import { removeFromGame } from '../removeFromGame';
import { commandedCardsOf, sourceCardsOf } from '../select';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The records of a removal that leads its stage, `remove`, one shape for each selector. The cards revealed this way
 * (#2308, Joachim) are the `removed` of the reveal's `revealDilemmas` record, and an order's own card after its exchange
 * (#3043, Borum) the `removed` of the exchange's `exchangeDiscard` record, which stay those kinds' records.
 */
export type RemoveRecord =
  // A dilemma removed from the game (#2013, Borg Nanoprobes): its name.
  | { step: 'remove'; removed: string }
  // The dilemma the trigger's `aboutToReturn` event named, removed from the game (#2637, Ambitious Intellect): its name.
  | { step: 'remove'; removed: string; eventDilemma: true }
  // The top of the dilemma pile removed from the game (#2284, Rayva Bureaucratic Ally), by name; none in a bot game or
  // from an empty pile.
  | { step: 'remove'; cards: string[] }
  // The resolving event's own removal (#2545, Common Purpose's "Remove this event from the game."): the entry's `removed`
  // names the event's end, so the record names no card.
  | { step: 'remove'; thisEvent: true }
  // The cards of the discard pile the player removed from the game (#2543, Bajoran Gratitude Festival), by name. With
  // `drawn` (#2657, Frantic Probe), the drawn dilemmas of the attempt's choice instead. With `atRandom` (#2689, Warrior's
  // Resolve), the card the page rolled, none of an empty discard pile.
  // With `each` (#2639, Cultist Attack), every card of the discard pile that passed the instruction's test, with no pick.
  | { step: 'remove'; fromDiscard: string[]; drawn?: true; atRandom?: true; each?: true }
  // The trigger's own card removed from the game (#2457, Annexation Drone), by name; none when it was gone already.
  | { step: 'remove'; ownCard: string[] }
  // The personnel the trigger's use named, removed from the game (#3276, Singular Purpose), by name; none when it was gone
  // already.
  | { step: 'remove'; eventSubject: string[] };

/**
 * The interrupt an order played, out of the game (#2697, Historical Monitor's "remove this interrupt from the game"): it
 * leaves the resolving zone removed (`finishResolving`), or, in the discard pile already, is flagged there. An event an
 * order used in the core (#2653, Point Blank Strike's "If you win, place this event on an opponent's ship involved")
 * leaves the core removed. A personnel's order (#3043, Borum Selfless Hero) removes it from the discard pile, where its
 * exchange put it, or from play with no exchange: "you must perform as much as you can and ignore the rest" (Glossary ›
 * actions › Effects, p. 15). The table and its name, none when it is gone or removed already. Null when the move does not
 * happen.
 */
export function removeOrderCard(table: TableState, id: string): { table: TableState; removed: string[] } | null {
  const name = cardName(table, id);
  if (table.resolving.some((c) => c.id === id)) {
    const next = finishResolving(table, id, true);
    return next === table ? null : { table: next, removed: [name] };
  }
  const here =
    table.core.some((c) => c.id === id) ||
    table.discard.some((c) => c.id === id && !c.removedFromGame) ||
    commandedCardsOf(table, { stopped: true }).some((c) => c.id === id);
  if (!here) return { table, removed: [] };
  const next = removeFromGame(table, [id]);
  return next ? { table: next, removed: [name] } : null;
}

/**
 * The cards the instruction's selector takes, in order, with the player's pick `ids`: null for a pick that is not one dilemma of
 * `removableDilemmasOf`. The top of the dilemma pile takes none in a bot game, where the table's pile is the bot's.
 * `used` is the trigger entry of a trigger's stage, which names the event's dilemma, `source` the id of the trigger's
 * own card, and `roll` the page's roll of a random selector.
 */
export function removedCardsOf(
  table: TableState,
  step: RemoveFromGameInstruction,
  ids: readonly string[] | undefined,
  revealed: readonly CardInstance[],
  used?: RecordEntry,
  source?: string,
  roll?: unknown,
): CardInstance[] | null {
  switch (step.of.kind) {
    case 'randomFromSource': {
      // Warrior's Resolve (#2689): the card at `roll`, a number from 0 to 1 the page rolled (`withShuffleOrders`), of the
      // source as it stands, so undo, redo and a reload remove the same card. An empty source removes none; null for a
      // source with cards and no roll.
      const from = sourceCardsOf(table, step.of.source);
      if (!from.length) return [];
      if (typeof roll !== 'number' || !(roll >= 0 && roll < 1)) return null;
      return [from[Math.floor(roll * from.length)]];
    }
    case 'eachFromSource': {
      // Cultist Attack (#2639): every card of the source that passes the test, with no pick.
      const { source, test } = step.of;
      return sourceCardsOf(table, source).filter((c) => downloadTakes({ test }, c.card));
    }
    case 'pickedDilemma': {
      if (!ids || ids.length !== 1) return null;
      const card = removableDilemmasOf(table, step.of).find((c) => c.id === ids[0]);
      return card ? [card] : null;
    }
    case 'dilemmaPileTop':
      return table.opponent === 'bot' ? [] : table.dilemmaPile.slice(0, step.of.count);
    case 'revealedThisWay':
      return removedThisWay(table, [...revealed], step);
    case 'sourceCard': {
      // The trigger's own card (#2457), wherever it now is; none once it left the table or was removed already.
      const found = source === undefined ? null : findInstanceAnywhere(table, source);
      return found && !found.instance.removedFromGame ? [found.instance] : [];
    }
    case 'eventSubject': {
      // Singular Purpose (#3276): the personnel the use named, while it is still in play, stopped or not. One who left play
      // meanwhile is not removed (Glossary › actions › Effects, p. 15).
      const ids = used?.kind === 'triggerUsed' && Array.isArray(used.eventSubjects) ? used.eventSubjects : [];
      const inPlay = commandedCardsOf(table, { stopped: true });
      return inPlay.filter((c) => ids.includes(c.id));
    }
    case 'thisCard':
      // The resolving event: the end of its stage removes it (`finishResolving`), so the instruction itself moves none.
      return [];
    case 'pickedFromSource': {
      // Bajoran Gratitude Festival (#2543): 0 to `upTo` distinct cards of the source, each one of its cards; Frantic Probe
      // (#2657) at least `atLeast`.
      if (!Array.isArray(ids)) return null;
      const from = sourceCardsOf(table, step.of.source);
      const picked = [...new Set(ids)];
      // With `orEach` (#3044), each card of a source that holds fewer than `atLeast`.
      const least = step.of.orEach ? Math.min(step.of.atLeast ?? 0, from.length) : (step.of.atLeast ?? 0);
      if (picked.length !== ids.length || picked.length > step.of.upTo || picked.length < least) return null;
      const cards = picked.map((id) => from.find((c) => c.id === id));
      return cards.every((c): c is CardInstance => c !== undefined) ? cards : null;
    }
    case 'eventDilemma': {
      // Ambitious Intellect (#2637): the dilemma the trigger's `aboutToReturn` event named, while it is the face-up top
      // card of the dilemma stack. Anywhere else it is no longer about to be returned, and none is removed.
      const id = used?.kind === 'triggerUsed' ? used.eventDilemma : undefined;
      const top = table.dilemmaStack[0];
      return id !== undefined && top?.id === id && top.face === 'up' ? [top] : [];
    }
  }
}

/**
 * Removes the cards of the instruction's selector from the game. The record is the stage's own for a pick or the top of the
 * pile; for the cards revealed this way, `removed` names them, and the caller writes them into the reveal's record. A
 * removal at random (#2689) gives its card as `picked`, for a modify of its cost after it. Null
 * when the selector refuses the input or a move does not happen.
 */
export function runRemoveFromGame(
  table: TableState,
  step: RemoveFromGameInstruction,
  ids: readonly string[] | undefined,
  revealed: readonly CardInstance[],
  used?: RecordEntry,
  source?: string,
  roll?: unknown,
): { table: TableState; record?: RemoveRecord; removed: string[]; picked?: CardInstance } | null {
  const cards = removedCardsOf(table, step, ids, revealed, used, source, roll);
  if (!cards) return null;
  const next = removeFromGame(
    table,
    cards.map((c) => c.id),
  );
  if (!next) return null;
  const removed = cards.map((c) => cardName(table, c.id));
  switch (step.of.kind) {
    case 'pickedDilemma':
      return { table: next, record: { step: 'remove', removed: removed[0] }, removed };
    case 'dilemmaPileTop':
      return { table: next, record: { step: 'remove', cards: removed }, removed };
    case 'revealedThisWay':
      return { table: next, removed };
    case 'thisCard':
      return { table: next, record: { step: 'remove', thisEvent: true }, removed };
    case 'randomFromSource':
      return { table: next, record: { step: 'remove', fromDiscard: removed, atRandom: true }, removed, picked: cards[0] };
    case 'eachFromSource':
      // Machinations (#2664): every drawn dilemma, named apart from the discard pile's cards as Frantic Probe's are.
      return {
        table: next,
        record: {
          step: 'remove',
          fromDiscard: removed,
          each: true,
          ...(step.of.source.kind === 'drawnDilemmas' ? { drawn: true as const } : {}),
        },
        removed,
      };
    case 'pickedFromSource':
      // Frantic Probe (#2657): the drawn dilemmas, named apart from the discard pile's cards.
      return {
        table: next,
        record: { step: 'remove', fromDiscard: removed, ...(step.of.source.kind === 'drawnDilemmas' ? { drawn: true as const } : {}) },
        removed,
      };
    case 'eventDilemma': {
      // "remove that dilemma from the game" in place of its return: the Resolve ends there, so its snapshot is resolved
      // and the press moves it no more, as Playing by the Rules' place ends it (`game/instructions/place/`).
      if (!cards.length) return { table: next, record: { step: 'remove', cards: [] }, removed };
      const attempt = next.attempt;
      const snapshot = attempt?.revealSnapshot;
      const ended =
        attempt && snapshot?.dilemmaId === cards[0].id && !snapshot.resolved
          ? { ...next, attempt: { ...attempt, revealSnapshot: { ...snapshot, resolved: true as const } } }
          : next;
      return { table: ended, record: { step: 'remove', removed: removed[0], eventDilemma: true }, removed };
    }
    case 'sourceCard':
      return { table: next, record: { step: 'remove', ownCard: removed }, removed };
    case 'eventSubject':
      return { table: next, record: { step: 'remove', eventSubject: removed }, removed };
  }
}

/** The stage's run of a removal from the game. */
function runRemoveStage(step: RemoveFromGameInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  const { lead, subject } = stage;
  // The verb remove from the game (#2297): a pick (#2013, Borg Nanoprobes) and the top of the dilemma pile (#2284,
  // Rayva) lead their stage; the cards revealed this way (#2308, Joachim) follow the reveal, whose record names them.
  // Each card of a source (#2639, Cultist Attack) needs no pick, so it may follow another instruction too.
  // An order's own card after its exchange (#3043) is the third.
  const ownAfter = step.of.kind === 'thisCard' && subject.kind === 'order';
  if (step.of.kind !== 'revealedThisWay' && step.of.kind !== 'eachFromSource' && !ownAfter && !lead) return null;
  // The interrupt an order played (#2697, Historical Monitor): out of the game at once, as its record names it.
  if (ownAfter) {
    // After an exchange of the card itself (#3043, Borum Selfless Hero) the exchange's record names it.
    const exchanged =
      !lead && stage.record?.step === 'exchangeDiscard' && 'into' in stage.record && stage.record.into === 'play'
        ? stage.record
        : undefined;
    if (!lead && !exchanged) return null;
    const ran = removeOrderCard(stage.table, subject.pending.id);
    if (!ran) return null;
    return {
      ...stage,
      table: ran.table,
      record: exchanged ? { ...exchanged, removed: ran.removed } : { step: 'remove', ownCard: ran.removed },
      removedCount: ran.removed.length,
    };
  }
  // The resolving event's own removal (#2545) ends its model, whose end removes it.
  if (step.of.kind === 'thisCard' && (subject.kind !== 'resolving' || !subject.last)) return null;
  // The trigger's own card (#2457, Annexation Drone), wherever it now is.
  const ran = runRemoveFromGame(stage.table, step, input.ids, stage.revealedThisWay, stage.triggerEntry, stage.sourceId, input.roll);
  if (!ran) return null;
  const record = ran.record
    ? ran.record
    : stage.record?.step === 'revealDilemmas'
      ? { ...stage.record, removed: ran.removed }
      : stage.record;
  return {
    ...stage,
    table: ran.table,
    // The card removed at random (#2689, Warrior's Resolve), for a modify of its cost after it.
    ...(step.of.kind === 'randomFromSource' ? { picked: ran.picked } : {}),
    record,
    removedCount: ran.removed.length,
  };
}

/** The prompt of a stage that a removal from the game leads. */
function removePrompt(step: RemoveFromGameInstruction, { table, send, pendingOrder }: PromptContext): ResolveStep | undefined {
  // The verb remove from the game (#2297): its pick, Borg Nanoprobes' (#2013) dilemma with no card on it, in the
  // core or on a mission card. The top of the dilemma pile and the cards revealed this way take no input.
  // The resolving event's own removal (#2545, Common Purpose) is a confirm, so the player makes the play's choice
  // first, and Cancel stays until then.
  if (step.of.kind === 'thisCard') {
    return {
      step: 'orderCost',
      // An order's interrupt (#2697, Historical Monitor); an order's event in the core (#2653, Point Blank Strike) is
      // an event.
      task:
        pendingOrder && !table.core.some((c) => c.id === pendingOrder.id)
          ? 'Remove this interrupt from the game'
          : 'Remove this event from the game',
      action: 'Remove',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  }
  // Warrior's Resolve (#2689): a confirm, then the page rolls the card of the source; an empty one removes none.
  if (step.of.kind === 'randomFromSource') {
    return {
      step: 'orderCost',
      task: `Remove a random card in ${cardSourceText(step.of.source)} from the game`,
      action: 'Remove',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  }
  // Cultist Attack (#2639): a confirm, then each card of the test leaves the game, with no pick.
  if (step.of.kind === 'eachFromSource') {
    return {
      step: 'orderCost',
      // Machinations (#2664): every drawn dilemma.
      task:
        step.of.source.kind === 'drawnDilemmas'
          ? 'Remove the dilemmas you drew from the game'
          : `Remove each ${step.of.testText} in ${cardSourceText(step.of.source)} from the game`,
      action: 'Remove',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  }
  // Bajoran Gratitude Festival (#2543): 0 to `upTo` cards of the discard pile, not those already removed.
  if (step.of.kind === 'pickedFromSource') {
    const cards = sourceCardsOf(table, step.of.source);
    const most = Math.min(step.of.upTo, cards.length);
    // Frantic Probe (#2657): "one or more of those dilemmas", at least `atLeast` of the drawn dilemmas.
    // Dukat Pah-Wraith Puppet (#3044): with `orEach`, each card when the source holds fewer.
    const least = step.of.orEach ? Math.min(step.of.atLeast ?? 0, cards.length) : (step.of.atLeast ?? 0);
    return {
      step: 'orderCost',
      task:
        step.of.source.kind === 'drawnDilemmas'
          ? `Remove ${least ? `${least} or more` : 'any'} of the dilemmas you drew from the game`
          : // Winn Adami (#2849): "two cards", no fewer.
            `Remove ${step.of.atLeast === step.of.upTo ? '' : 'up to '}${step.of.upTo} cards in your discard pile from the game`,
      action: 'Remove',
      count: most,
      upTo: true,
      ...(least ? { accepts: (ids: string[]) => ids.length >= least } : {}),
      cards,
      onPay: (ids) => send({ ids }),
    };
  }
  if (step.of.kind !== 'pickedDilemma') return undefined;
  return {
    step: 'removeDilemma',
    cards: removableDilemmasOf(table, step.of),
    placeOf: (id) => inPlayPlaceOf(table, id),
    ...(step.of.pileTop !== undefined
      ? {
          what: {
            task: 'Choose one of the dilemmas you examined to remove from the game',
            none: 'The dilemma pile is empty: nothing to remove.',
          },
        }
      : {}),
    ...(step.of.onMission
      ? {
          what: {
            task: `Choose ${step.of.onMission.testText} on a mission to remove from the game`,
            none: `No ${step.of.onMission.testText.replace(/^an? /, '')} is on a mission: nothing to remove.`,
          },
        }
      : {}),
    onRemove: (id) => send({ ids: [id] }),
  };
}

/** The game half of `removeFromGame`. */
export const removeFromGameRunner: InstructionRunner<RemoveFromGameInstruction, RemoveRecord> = {
  recordName: () => 'remove',
  leadsWithoutInput: (step) =>
    // The top of the dilemma pile removed from the game (#2284, Rayva Bureaucratic Ally).
    step.of.kind === 'dilemmaPileTop' ||
    // The dilemma of the trigger's `aboutToReturn` event removed from the game (#2637, Ambitious Intellect).
    step.of.kind === 'eventDilemma' ||
    // The trigger's own card removed from the game (#2457, Annexation Drone).
    step.of.kind === 'sourceCard' ||
    // The personnel the trigger's use named removed from the game (#3276, Singular Purpose).
    step.of.kind === 'eventSubject',
  run: runRemoveStage,
  prompt: removePrompt,
  // A removal of a random card of a source (#2689, Warrior's Resolve) carries the roll, so undo, redo and a reload remove
  // the same card. It never replaces a roll the action has, and it rolls with or without an order.
  roll: (step, _table, action) =>
    step.of.kind === 'randomFromSource' && action.roll === undefined ? { ...action, roll: Math.random() } : undefined,
  records: {
    remove: {
      isValid: (s) => {
        if ('thisEvent' in s) return s.thisEvent === true;
        if ('fromDiscard' in s)
          return (
            isNames(s.fromDiscard) &&
            (s.drawn === undefined || s.drawn === true) &&
            (s.atRandom === undefined || s.atRandom === true) &&
            (s.each === undefined || s.each === true)
          );
        if ('ownCard' in s) return isNames(s.ownCard);
        if ('eventSubject' in s) return isNames(s.eventSubject);
        return 'cards' in s ? isNames(s.cards) : typeof s.removed === 'string' && s.removed !== '';
      },
      clauses: (s) => {
        // The event's own removal (#2545): the entry's end says it, "and Common Purpose was removed from the game".
        if ('thisEvent' in s) return [];
        // Bajoran Gratitude Festival (#2543): "removed Tricorder and Phaser of the discard pile from the game".
        // Frantic Probe (#2657): "removed Invented Wall of the dilemmas drawn from the game".
        if ('fromDiscard' in s && s.drawn)
          return [
            s.fromDiscard.length
              ? `removed ${cardsText(s.fromDiscard)} of the dilemmas drawn from the game`
              : 'removed no dilemma drawn from the game',
          ];
        // Warrior's Resolve (#2689): "removed Kurn at random of the discard pile from the game".
        if ('fromDiscard' in s && s.atRandom)
          return [
            s.fromDiscard.length
              ? `removed ${cardsText(s.fromDiscard)} at random of the discard pile from the game`
              : 'removed no card of the discard pile from the game',
          ];
        if ('fromDiscard' in s)
          return [
            s.fromDiscard.length
              ? `removed ${cardsText(s.fromDiscard)} of the discard pile from the game`
              : 'removed no card of the discard pile from the game',
          ];
        // Annexation Drone (#2457): "removed Annexation Drone from the game".
        if ('ownCard' in s) return [s.ownCard.length ? `removed ${cardsText(s.ownCard)} from the game` : 'removed no card from the game'];
        // Singular Purpose (#3276): "removed Data from the game".
        if ('eventSubject' in s)
          return [s.eventSubject.length ? `removed ${cardsText(s.eventSubject)} from the game` : 'removed no personnel from the game'];
        if ('cards' in s)
          return [
            s.cards.length
              ? `removed ${cardsText(s.cards)}, the top of the dilemma pile, from the game`
              : 'removed no dilemma from the game',
          ];
        return [`removed ${s.removed} from the game`];
      },
    },
  },
};
