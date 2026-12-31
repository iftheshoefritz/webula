// The verb remove from the game of the shared interpreter (#2297), on the move primitive to the discard pile. Glossary ›
// remove from the game (p. 19): "When game text instructs you to remove a card from the game, do not place it in any
// discard pile. Instead, separate it from all other cards in the game." The table keeps such a card in the discard pile,
// flagged `removedFromGame`, as the `'remove'` op of a Resolve does; a move out of the discard pile clears the flag. The
// verb reads its selector (`RemoveOf`) and moves the cards it gives; no card row names the move.
//
// The records keep the shapes the one-card kind `removeDilemma` wrote, so a saved game's log and its replays read the
// same: `remove` with the picked dilemma by name (Borg Nanoprobes), `remove` with the top of the dilemma pile by name
// (Rayva Bureaucratic Ally), and the `removed` of the reveal's `revealDilemmas` record for the cards revealed this way
// (Joachim Sensible Challenger). A card of a source removed at random (#2689, Warrior's Resolve) records `remove` with
// `fromDiscard` and `atRandom`, each card of a source that passes a test (#2639, Cultist Attack) with `fromDiscard` and
// `each`. The resolving event's own removal (#2545) records `remove` with `thisEvent`, and its
// entry's `removed` says the event left the game. A trigger's own card (#2457) records `remove` with `ownCard`. `removedFromGameEventsOf` (`gameEvents.ts`) reads them back as `removedFromGame`, never
// `discarded`.

import { downloadTakes, type RemoveFromGameInstruction } from '../../../../lib/effectSteps';
import { removableDilemmasOf } from '../orders';
import { type CardInstance, findInstanceAnywhere, tableReducer, type TableState } from '../tableReducer';
import { removedThisWay } from './examine';
import { finishResolving } from './resolve';
import { moveCards } from './move';
import type { EffectStepRecord, RecordEntry } from './record/entries';
import { cardName } from './record/entryFor';
import { commandedCardsOf, sourceCardsOf } from './select';

/**
 * Removes the cards `ids` from the game, in order: each to the discard pile (the move primitive), then flagged. Null when
 * one of the moves does not happen, so a failed removal changes nothing. Shared with the bot's dilemmas placed on the
 * table (`placedTurnEnd.ts`).
 */
export function removeFromGame(table: TableState, ids: readonly string[]): TableState | null {
  const moved = moveCards(table, ids, { to: 'discard' });
  if (!moved || !ids.length) return moved;
  return tableReducer(moved, { type: 'setRemovedFromGame', ids: [...ids], removedFromGame: true });
}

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
): { table: TableState; record?: EffectStepRecord; removed: string[]; picked?: CardInstance } | null {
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
      // and the press moves it no more, as Playing by the Rules' place ends it (`game/place.ts`).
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
  }
}
