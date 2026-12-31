// The verbs destroy, discard and kill of the shared interpreter (#2329), on the move primitive to the discard pile.
// Rulebook v4, Play and Draw Cards › Important Game Terms (p. 9): "**Discard**, **Destroy**, and **Kill**: These words
// refer to placing a card in its owner's discard pile. Discard means that the card comes from a player's hand or deck.
// Destroy and Kill mean that the card comes from in play." Each verb reads its selector (`DestroyOf`, `DiscardOf`,
// `KillOf`) and moves the cards it gives; no card row names the move.
//
// The records keep the shapes the one-card kinds wrote before the verbs, so a saved game's log, its events and its
// replays read the same: `destroy` with the cards by name (Sickbay's `destroyThis`, and the events in play of the
// one-card kind `destroyEvent`, #2347), the count `discardedTop` on the stage's record (Quintessence's `discardTop`),
// `discard` with the cards by name (the hand's pick of the one-card kind `discardFromHand`, #2353), and `killRandom`
// with the card by name (Empok Nor's `killRandom`). `discardPileEventsOf` (`gameEvents.ts`) reads them
// back as game events. Ba'ku Planet's picked kill (#2347) is a completion's: its moves (`killMoves`) go into the
// completion's batch, and the `missionCompleted` record names the killed (`effect.killed`).

import { printedCost } from '../../../../lib/playCost';
import {
  discardableFromHand,
  downloadTakes,
  handCount,
  type DestroyInstruction,
  type DiscardOf,
  type DiscardInstruction,
  type FromHand,
  type KillOf,
  type KillPickedOf,
} from '../../../../lib/effectSteps';
import { type CardInstance, findInstanceAnywhere, type TableAction, tableReducer, type TableState } from '../tableReducer';
import { faceKillCandidatesOf } from '../triggers';
import type { EffectRecordStepName, EffectStepRecord } from './record/entries';
import { cardName } from './record/entryFor';
import { moveCards } from './move';
import { commandedCardsOf } from './select';
import { ownerOf } from '../playRules';

/** The moves of the cards `ids` to the discard pile, in order: the table actions of `toDiscardPile`. */
const discardPileMoves = (ids: readonly string[]): TableAction[] => ids.map((id) => ({ type: 'move', id, to: 'discard' }));

/** Moves the cards `ids` to the discard pile, in order (the move primitive); none changes nothing. */
export const toDiscardPile = (table: TableState, ids: readonly string[]): TableState => discardPileMoves(ids).reduce(tableReducer, table);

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

/** The player's pick of a destroy whose selector waits for one (`destroyNeedsNoPick`): the ids sent, and the cards it may take. */
export interface DestroyPick {
  ids: unknown;
  candidates: CardInstance[];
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
): { table: TableState; record: EffectStepRecord } | null {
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

/**
 * The names of the cards placed on each card of `ids` (#2959), which the move sends to the discard pile with it, the crew
 * of a placed ship too, in the order of `ids`; none when no card had any. Medical Teams' "When this event is destroyed,
 * you may place each personnel here at your headquarters mission" reads them from the `destroyed` event.
 */
const placedOnNames = (table: TableState, ids: string[]): { placedOn?: string[][] } => {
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
): { table: TableState; record: EffectStepRecord } | null {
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

/** The name of a kill's record, by its selector: the record name of the one-card kind it replaced. */
export const killRecordName = (of: KillOf): Extract<EffectRecordStepName, 'kill' | 'killRandom'> =>
  of.kind === 'randomAboutToFace' ? 'killRandom' : 'kill';

/**
 * The personnel an order's picked kill may take (#2696, Flaw in the Plan): those the player commands anywhere in play,
 * stopped ones too ("When your card is stopped, you do not "lose command" of that card", Glossary › stopped, p. 19),
 * that pass the test; with `owned`, only those the player owns.
 */
export const orderKillCandidatesOf = (table: TableState, of: KillPickedOf): CardInstance[] =>
  commandedCardsOf(table, { stopped: true }).filter(
    (c) =>
      String(c.card?.type ?? '').toLowerCase() === 'personnel' &&
      downloadTakes({ test: of.test }, c.card) &&
      (!of.owned || ownerOf(c) === 'player'),
  );

/** How many personnel a picked kill of `candidates` must take (#2696): exactly `upTo`, or each when fewer; else any. */
export const killPickCount = (of: KillPickedOf, candidates: number): number | undefined =>
  of.exactly ? Math.min(of.upTo, candidates) : undefined;

/**
 * Kills the personnel the page rolled for a random selector (#2185, Empok Nor Deadly Salvage), `ids`, one of those about
 * to face the dilemma (`faceKillCandidatesOf`); null for a roll that is not one of them. With none to kill the stage
 * kills no one. An order's pick of the player (`picked`, #2696, Flaw in the Plan) kills `ids`, distinct candidates of
 * `orderKillCandidatesOf`, as many as `killPickCount` asks, or up to `upTo`. A completion's pick (Ba'ku Planet) runs in
 * the completion's panel, on `killMoves`. The ability's own card (`thisCard`, #3043) is `source`, killed while it is in
 * play; otherwise the stage kills no one.
 */
export function runKill(
  table: TableState,
  of: KillOf,
  ids: readonly string[],
  source?: string,
): { table: TableState; record: EffectStepRecord } | null {
  if (of.kind === 'thisCard') {
    const here = source !== undefined && commandedCardsOf(table, { stopped: true }).some((c) => c.id === source);
    return { table: here ? toDiscardPile(table, [source]) : table, record: { step: 'kill', cards: here ? [cardName(table, source)] : [] } };
  }
  if (of.kind === 'picked') {
    const candidates = orderKillCandidatesOf(table, of).map((c) => c.id);
    const picked = [...new Set(ids)];
    const wanted = killPickCount(of, candidates.length);
    if (
      picked.length !== ids.length ||
      (wanted === undefined ? picked.length > of.upTo : picked.length !== wanted) ||
      !picked.every((id) => candidates.includes(id))
    )
      return null;
    return { table: toDiscardPile(table, picked), record: { step: 'kill', cards: picked.map((id) => cardName(table, id)) } };
  }
  const candidates = faceKillCandidatesOf(table);
  if (!candidates.length) return { table, record: { step: 'killRandom', cards: [] } };
  if (ids.length !== 1 || !candidates.includes(ids[0])) return null;
  return { table: toDiscardPile(table, ids), record: { step: 'killRandom', cards: [cardName(table, ids[0])] } };
}

/**
 * The moves of a kill of the personnel `ids` (#1909, #2347, Ba'ku Planet's `picked`), each to the discard pile, in the
 * order picked: the kill's runner for a completion, whose batch dispatches them after `setMissionCompleted`, so the
 * completion and its kills are one log entry, which names the killed (`effect.killed`) and gives `killed`.
 */
export const killMoves = (ids: readonly string[]): TableAction[] => discardPileMoves(ids);
