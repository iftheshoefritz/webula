// The verbs destroy, discard and kill of the shared interpreter (#2329), on the move primitive to the discard pile.
// Rulebook v4, Play and Draw Cards › Important Game Terms (p. 9): "**Discard**, **Destroy**, and **Kill**: These words
// refer to placing a card in its owner's discard pile. Discard means that the card comes from a player's hand or deck.
// Destroy and Kill mean that the card comes from in play." Each verb reads its selector (`DestroyOf`, `DiscardOf`,
// `KillOf`) and moves the cards it gives; no card row names the move.
//
// The records keep the shapes the one-card kinds wrote before the verbs, so a saved game's log, its events and its
// replays read the same: `destroy` with the cards by name (Sickbay's `destroyThis`), the count `discardedTop` on the
// stage's record (Quintessence's `discardTop`), and `killRandom` with the card by name (Empok Nor's `killRandom`).
// `destroyedEventsOf`, `discardedEventsOf` and `killedEventsOf` (`gameEvents.ts`) read them back as game events.

import { printedCost } from '../../../../lib/playCost';
import type { DestroyStep, DiscardOf, DiscardStep, KillOf } from '../../../../lib/effectSteps';
import { type CardInstance, tableReducer, type TableState } from '../tableReducer';
import { faceKillCandidatesOf } from '../triggers';
import type { EffectRecordStepName, EffectStepRecord } from './record/entries';
import { cardName } from './record/entryFor';

/** Moves the cards `ids` to the discard pile, in order (the move primitive); none changes nothing. */
export const toDiscardPile = (table: TableState, ids: readonly string[]): TableState =>
  ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table);

/** The cards a discard's selector takes, in order: the top of the draw deck, as many as it holds. */
export function discardedCardsOf(table: TableState, of: DiscardOf, downloaded: readonly CardInstance[]): CardInstance[] {
  switch (of.kind) {
    case 'drawDeckTop': {
      // Quintessence (#1904): as many as the printed cost of the card the download took.
      const count = typeof of.count === 'number' ? of.count : downloaded.reduce((sum, c) => sum + printedCost(c.card), 0);
      return table.drawDeck.slice(0, count);
    }
  }
}

/** Discards the cards of the step's selector; the stage's record counts them (`discardedTop`). */
export function runDiscard(table: TableState, step: DiscardStep, downloaded: readonly CardInstance[]): { table: TableState; discardedTop: number } {
  const cards = discardedCardsOf(table, step.of, downloaded);
  return { table: toDiscardPile(table, cards.map((c) => c.id)), discardedTop: cards.length };
}

/**
 * Destroys the cards of the step's selector: the trigger's own card `source` while it is in the core, with the cards
 * placed on it (#2190, Sickbay). A card gone already is not destroyed, and the record names none.
 */
export function runDestroy(table: TableState, step: DestroyStep, source: string): { table: TableState; record: EffectStepRecord } {
  switch (step.of.kind) {
    case 'thisCard': {
      const here = table.core.some((c) => c.id === source);
      return { table: here ? toDiscardPile(table, [source]) : table, record: { step: 'destroy', cards: here ? [cardName(table, source)] : [] } };
    }
  }
}

/** The name of a kill's record, by its selector: the record name of the one-card kind it replaced. */
export const killRecordName = (of: KillOf): Extract<EffectRecordStepName, 'kill' | 'killRandom'> => (of.kind === 'randomAboutToFace' ? 'killRandom' : 'kill');

/**
 * Kills the personnel the page rolled for a random selector (#2185, Empok Nor Deadly Salvage), `ids`, one of those about
 * to face the dilemma (`faceKillCandidatesOf`); null for a roll that is not one of them. With none to kill the stage
 * kills no one. A pick of the player (`picked`, Ba'ku Planet) runs in the completion's panel, not here.
 */
export function runKill(table: TableState, of: KillOf, ids: readonly string[]): { table: TableState; record: EffectStepRecord } | null {
  if (of.kind !== 'randomAboutToFace') return null;
  const candidates = faceKillCandidatesOf(table);
  if (!candidates.length) return { table, record: { step: 'killRandom', cards: [] } };
  if (ids.length !== 1 || !candidates.includes(ids[0])) return null;
  return { table: toDiscardPile(table, ids), record: { step: 'killRandom', cards: [cardName(table, ids[0])] } };
}
