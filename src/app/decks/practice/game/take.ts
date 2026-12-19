// The verb take of the shared interpreter (#2360): the cards of the row's selector (`TakeOf`) into the hand or the draw
// deck. The hand is not in play, so a take there is no place (Glossary › play and place, p. 18: "When you "place" a
// card somewhere in play"). A card taken into the hand goes through the show primitive (`showCards`), shown to all
// players: Glossary › discarding (p. 17), "Whenever you take a card from your discard pile, you must reveal that card to
// all players." A take into the draw deck goes through the move primitive (`moveCards`); a move out of the discard pile
// clears the flag of a card removed from the game.
//
// The record keeps the shape the one-card kind `fromDiscardToDeck` wrote, so a saved game's log, its events and its
// replays read the same: `fromDiscard` with `to: 'hand'` and the cards of the bot's brig named apart (`fromBotBrig`,
// #2197, U.S.S. Phoenix Wayward Starship, #2264, Kira Nerys Impassioned Major), and `fromDiscard` with no `to` for the
// cards removed from the game into the draw deck (#2282, Elder T'Pol Displaced Survivor). `takenEventsOf`
// (`gameEvents.ts`) reads a take into the hand back as `taken`; the take into the draw deck wrote the shape of a place
// into the draw deck (#2359), so it reads back as `placed`.

import { downloadTakes, type TakeOf, type TakeStep } from '../../../../lib/effectSteps';
import type { CardInstance, TableState } from '../tableReducer';
import { moveCards } from './move';
import type { EffectStepRecord } from './record/entries';
import { cardName } from './record/entryFor';
import { sourceCardsOf } from './select';
import { showCards } from './show';

/** The cards a take may take (#2360): those of its source, then those of `orFrom`, each that passes its test. */
export const takeCandidates = (table: TableState, of: TakeOf): CardInstance[] =>
  [...sourceCardsOf(table, of.source), ...(of.kind === 'pickedFromSource' && of.orFrom ? sourceCardsOf(table, of.orFrom) : [])].filter(
    (c) => downloadTakes({ test: of.test }, c.card),
  );

/**
 * Runs a take stage on `table` with the player's pick `ids`: the table after it and its record, or null when the stage
 * does not fit. A pick takes 0 to `upTo` cards of the candidates, and one while one is there; `eachFromSource` takes
 * every candidate, which the panel sends.
 */
export function runTake(table: TableState, step: TakeStep, ids: unknown): { table: TableState; record: EffectStepRecord } | null {
  if (!Array.isArray(ids)) return null;
  const picked = [...new Set(ids as unknown[])];
  const candidates = takeCandidates(table, step.of);
  if (picked.length !== ids.length || !picked.every((id) => candidates.some((c) => c.id === id))) return null;
  if (
    step.of.kind === 'eachFromSource'
      ? picked.length !== candidates.length
      : picked.length > step.of.upTo || (!picked.length && candidates.length)
  )
    return null;
  const taken = picked as string[];
  const moved =
    step.to.kind === 'hand' ? showCards(table, taken, 'allPlayers', { to: 'hand' })?.table : moveCards(table, taken, { to: 'drawDeck' });
  if (!moved) return null;
  // Kira Nerys's source (#2264, #2318), the bot's brig, is named apart from the discard pile's cards.
  const fromBrig = taken.filter((id) => table.botBrig.some((c) => c.id === id));
  return {
    table: moved,
    record: {
      step: 'fromDiscard',
      cards: taken.map((id) => cardName(table, id)),
      ...(step.to.kind === 'hand' ? { to: 'hand' as const } : {}),
      ...(fromBrig.length ? { fromBotBrig: fromBrig.map((id) => cardName(table, id)) } : {}),
    },
  };
}
