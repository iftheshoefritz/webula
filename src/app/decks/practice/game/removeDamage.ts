// The verb remove damage of the shared interpreter (#2297), on the move primitive. Other Important Rules › Damage
// (p. 14): "You may remove damage by …", and "When you remove a damage card, place it in its owner's discard pile.
// Exception: Any dilemma is returned face up to the bottom of its owner's dilemma pile." It is the leaves-play rule of
// Glossary › discarding (p. 17): "When a card leaves play for any reason, any cards played on that card are placed in
// their owners' discard piles. Exception: Any dilemmas are returned face up to the bottom of their owners' dilemma pile
// instead." So a removal is neither a discard nor a place: its own verb, with its own event, `damageRemoved`.
//
// The record keeps the shape the instruction wrote before the verb (`removeDamage`, with the card, the ship and where the card
// went), so a saved game's log and its replays read the same. `damageRemovedEventsOf` (`gameEvents.ts`) reads it back.

import type { RemoveDamageInstruction } from '../../../../lib/effectSteps';
import { removeDamageCandidates, removeDamageShipsOf } from '../orders';
import type { CardInstance, TableState } from '../tableReducer';
import { type MovePlace, moveCards } from './move';
import { removeFromGame } from './removeFromGame';
import type { EffectStepRecord } from './record/entries';
import { cardName } from './record/entryFor';

const isDilemma = (card: CardInstance): boolean => String(card.card?.type ?? '').toLowerCase() === 'dilemma';

/** Where a removed Damage card goes: a dilemma to the bottom of the dilemma pile, any other card to the discard pile. */
export const damageRemovedTo = (card: CardInstance): MovePlace =>
  isDilemma(card) ? { to: 'dilemmaPile', position: 'bottom' } : { to: 'discard' };

/**
 * Removes the Damage card the player picked, `ids`, from a ship the instruction reads for the subject's card `sourceId`. With no
 * candidate the instruction takes no pick and changes nothing: "you may take that action even if it will have no effect"
 * (Glossary › actions › Effects, p. 15). Null for a pick that is not a candidate, or a move that does not happen. In a bot
 * game the dilemma pile is the bot's, the owner of every dilemma on the table.
 */
export function runRemoveDamage(
  table: TableState,
  step: RemoveDamageInstruction,
  sourceId: string,
  ids: readonly string[],
): { table: TableState; record: EffectStepRecord } | null {
  const ships = removeDamageShipsOf(table, sourceId, step);
  const candidates = removeDamageCandidates(table, sourceId, step);
  if (candidates.length === 0) {
    if (ids.length !== 0) return null;
    // Emergency Repairs (#2623) picks among the player's ships: the record keeps the words of its selector.
    if (step.ship) return { table, record: { step: 'removeDamage', from: step.ship.text } };
    return { table, record: { step: 'removeDamage', ...(ships.length === 1 ? { ship: cardName(table, ships[0].id) } : {}) } };
  }
  const card = ids.length === 1 ? candidates.find((c) => c.id === ids[0]) : undefined;
  if (!card) return null;
  const ship = ships.find((sh) => (sh.placedOn ?? []).some((c) => c.id === card.id));
  // Emergency Repairs (#2623): "Remove a Damage card on that ship from the game", a dilemma too.
  const next = step.removeFromGame ? removeFromGame(table, [card.id]) : moveCards(table, [card.id], damageRemovedTo(card));
  if (!next) return null;
  return {
    table: next,
    record: {
      step: 'removeDamage',
      card: cardName(table, card.id),
      ...(ship ? { ship: cardName(table, ship.id) } : {}),
      to: step.removeFromGame ? 'removed' : isDilemma(card) ? 'dilemmaPile' : 'discard',
    },
  };
}
