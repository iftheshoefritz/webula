// The verb take of the shared interpreter (#2360): the cards of the row's selector (`TakeOf`) into the hand, the draw
// deck, or the discard pile (#2879). The hand is not in play, so a take there is no place (Glossary › play and place,
// p. 18: "When you "place" a card somewhere in play"). A card taken into the hand goes through the show primitive
// (`showCards`), shown to all players: Glossary › discarding (p. 17), "Whenever you take a card from your discard pile,
// you must reveal that card to all players." A take into the draw deck goes through the move primitive (`moveCards`); a
// move out of the discard pile clears the flag of a card removed from the game.
//
// The record keeps the shape the one-card kind `fromDiscardToDeck` wrote, so a saved game's log, its events and its
// replays read the same: `fromDiscard` with `to: 'hand'`, or `to: 'discardPile'` for a take of the cards removed from
// the game back into the discard pile (#2879), and the cards of the bot's brig named apart (`fromBotBrig`, #2197,
// U.S.S. Phoenix Wayward Starship, #2264, Kira Nerys Impassioned Major), and `fromDiscard` with no `to` for the
// cards removed from the game into the draw deck (#2282, Elder T'Pol Displaced Survivor). `takenEventsOf`
// (`gameEvents.ts`) reads a take into the hand or the discard pile back as `taken`; the take into the draw deck wrote the shape of a place
// into the draw deck (#2359), so it reads back as `placed`.
//
// A take of the discard pile into the hand is "about to take" first (#2439, `cards.aboutToTake`): each picked card that
// a prevent of that instruction answers (`aboutToTakePreventsOf`, Emanations) goes where the row's place sends it instead, and
// the record names those cards and the card that prevented them in `prevented`, read back as `placed`.

import { downloadTakes, type PlaceTo, type TakeOf, type TakeInstruction } from '../../../../lib/effectSteps';
import type { TriggerRow } from '../../../../lib/triggers/model';
import { aboutToTakePreventsOf } from '../triggers';
import { tableReducer, type CardInstance, type TableState } from '../tableReducer';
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
 * does not fit. A pick takes 0 to `upTo` cards of the candidates, and one while one is there; with `exactly` (#2531),
 * `upTo` of them, or each when fewer; `eachFromSource` takes every candidate, which the panel sends.
 */
export function runTake(table: TableState, step: TakeInstruction, ids: unknown): { table: TableState; record: EffectStepRecord } | null {
  if (!Array.isArray(ids)) return null;
  const picked = [...new Set(ids as unknown[])];
  const candidates = takeCandidates(table, step.of);
  if (picked.length !== ids.length || !picked.every((id) => candidates.some((c) => c.id === id))) return null;
  if (
    step.of.kind === 'eachFromSource'
      ? picked.length !== candidates.length
      : step.of.exactly
        ? picked.length !== Math.min(step.of.upTo, candidates.length)
        : picked.length > step.of.upTo || (!picked.length && candidates.length)
  )
    return null;
  const picks = picked as string[];
  const prevents = step.to.kind === 'hand' ? aboutToTakePreventsOf(table, picks) : [];
  const prevented = prevents.filter((p) => preventedTo(p.row) !== null);
  const taken = picks.filter((id) => !prevented.some((p) => p.id === id));
  // "Whenever you take a card from your discard pile, you must reveal that card" (Glossary › discarding, p. 17): a
  // prevented card is not taken, so it is not revealed; it goes where the prevent places it.
  const placed = prevented.reduce<TableState | null>(
    (t, p) => (t ? moveCards(t, [p.id], { to: 'drawDeck', position: preventedTo(p.row) === 'drawDeckTop' ? 'top' : 'bottom' }) : null),
    table,
  );
  if (!placed) return null;
  const moved =
    step.to.kind === 'hand'
      ? taken.length
        ? showCards(placed, taken, 'allPlayers', { to: 'hand' })?.table
        : placed
      : step.to.kind === 'discardPile'
        ? // Benjamin Sisko Man of Two Worlds (#2879): the cards removed from the game lie in the discard pile already, so
          // the take clears their flag where they lie.
          taken.length
          ? tableReducer(table, { type: 'setRemovedFromGame', ids: taken, removedFromGame: false })
          : table
        : moveCards(table, taken, { to: 'drawDeck' });
  if (!moved) return null;
  // Kira Nerys's source (#2264, #2318), the bot's brig, is named apart from the discard pile's cards.
  const fromBrig = taken.filter((id) => table.botBrig.some((c) => c.id === id));
  // Susan Khouri Humane Caregiver (#3053): a card returned from an event of the core, named with that event.
  const event = step.of.source.kind === 'onYourEvents' ? table.core.find((e) => e.placedOn?.some((c) => taken.includes(c.id))) : undefined;
  return {
    table: moved,
    record: {
      step: 'fromDiscard',
      cards: taken.map((id) => cardName(table, id)),
      ...(step.to.kind === 'hand' ? { to: 'hand' as const } : step.to.kind === 'discardPile' ? { to: 'discardPile' as const } : {}),
      ...(fromBrig.length ? { fromBotBrig: fromBrig.map((id) => cardName(table, id)) } : {}),
      ...(step.of.source.kind === 'onYourEvents' ? { fromEvent: event ? cardName(table, event.id) : '' } : {}),
      ...(prevented.length ? { prevented: { by: prevented[0].by, cards: prevented.map((p) => cardName(table, p.id)) } } : {}),
    },
  };
}

// Where a prevent of the take sends the card (#2439): the destination of the row's place, the bottom or the top of the
// draw deck, or null for a row that places it nowhere the take knows.
function preventedTo(row: TriggerRow): Extract<PlaceTo['kind'], 'drawDeckBottom' | 'drawDeckTop'> | null {
  const place = row.steps.find((s) => s.kind === 'place');
  return place?.kind === 'place' && (place.to.kind === 'drawDeckBottom' || place.to.kind === 'drawDeckTop') ? place.to.kind : null;
}
