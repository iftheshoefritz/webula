// The game half of the instruction kind `removeDamage` (#3228, #3167): its run, its prompt, and its record with the
// record's check and log text. Its data half is `src/lib/instructions/removeDamage.ts`.
//
// The verb remove damage of the shared interpreter (#2297), on the move primitive. Other Important Rules › Damage
// (p. 14): "You may remove damage by …", and "When you remove a damage card, place it in its owner's discard pile.
// Exception: Any dilemma is returned face up to the bottom of its owner's dilemma pile." It is the leaves-play rule of
// Glossary › discarding (p. 17): "When a card leaves play for any reason, any cards played on that card are placed in
// their owners' discard piles. Exception: Any dilemmas are returned face up to the bottom of their owners' dilemma pile
// instead." So a removal is neither a discard nor a place: its own verb, with its own event, `damageRemoved`.
//
// The record keeps the shape the instruction wrote before the verb (`removeDamage`, with the card, the ship and where the card
// went), so a saved game's log and its replays read the same. `damageRemovedEventsOf` (`gameEvents.ts`) reads it back.

import type { RemoveDamageInstruction } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { inPlayPlaceOf, removeDamageCandidates, removeDamageShipsOf } from '../../orders';
import type { CardInstance, TableState } from '../../tableReducer';
import { type MovePlace, moveCards } from '../move';
import { removeFromGame } from '../removeFromGame';
import { cardName } from '../record/entryFor';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * A Damage card removed from a ship (#2019): the card, the ship, and where it went, the discard pile or (a
 * dilemma) the bottom of the dilemma pile. With no card, the instruction had no effect: no Damage card on `ship`, or,
 * with no `ship` either, the order's card was not aboard a ship. `from` (#2623): the words of the ships the player
 * picks among, none of them with a Damage card.
 */
export type RemoveDamageRecord = {
  step: 'removeDamage';
  card?: string;
  ship?: string;
  from?: string;
  to?: 'discard' | 'dilemmaPile' | 'removed';
};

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
): { table: TableState; record: RemoveDamageRecord } | null {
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

function runRemoveDamageStage(step: RemoveDamageInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  const { subject } = stage;
  // The verb remove damage (#2297): B'Elanna Torres Straightforward Engineer (#2019), one Damage card on her ship. A
  // trigger's ship (#2188) is its source: the ship of the removal of damage at a headquarters, or a ship at Tellarite
  // Cargo Lane's mission. A play's (#2849, The Doctor Emergency Command Hologram) is the played card.
  if ((subject.kind !== 'order' && subject.kind !== 'trigger' && subject.kind !== 'play') || !Array.isArray(input.ids)) return null;
  const sourceId = subject.kind === 'trigger' ? subject.pending.target.source : subject.pending.id;
  const ran = runRemoveDamage(stage.table, step, sourceId, input.ids);
  if (!ran) return null;
  return { ...stage, table: ran.table, record: ran.record };
}

function removeDamagePrompt(
  step: RemoveDamageInstruction,
  { table, send, sourceId, played, pendingTrigger }: PromptContext,
): ResolveStep | undefined {
  // B'Elanna Torres Straightforward Engineer (#2019): a Damage card on the ship the order's card is aboard. A
  // trigger's (#2188): on the ship of the removal of damage at a headquarters, or on a ship at its mission. A play's
  // (#2849): the played card.
  const holder = sourceId ?? played?.id ?? pendingTrigger?.target.source;
  if (!holder) return undefined;
  return {
    step: 'removeDamage',
    ships: removeDamageShipsOf(table, holder, step),
    ...(step.ship ? { shipText: step.ship.text } : {}),
    cards: removeDamageCandidates(table, holder, step),
    placeOf: (id) => inPlayPlaceOf(table, id),
    onRemove: (ids) => send({ ids }),
  };
}

/** The game half of `removeDamage`. */
export const removeDamageRunner: InstructionRunner<RemoveDamageInstruction, RemoveDamageRecord> = {
  recordName: () => 'removeDamage',
  // It waits for the player's pick.
  leadsWithoutInput: () => false,
  run: runRemoveDamageStage,
  prompt: removeDamagePrompt,
  records: {
    removeDamage: {
      isValid: (s) => {
        if (s.ship !== undefined && (typeof s.ship !== 'string' || s.ship === '')) return false;
        if (s.from !== undefined && (typeof s.from !== 'string' || s.from === '' || s.card !== undefined)) return false;
        if (s.card === undefined) return s.to === undefined;
        return (
          typeof s.card === 'string' &&
          s.card !== '' &&
          typeof s.ship === 'string' &&
          (s.to === 'discard' || s.to === 'dilemmaPile' || s.to === 'removed')
        );
      },
      clauses: (s) => {
        // "removed Crippling Attack from U.S.S. Voyager to the bottom of the dilemma pile"
        if (s.card)
          // Emergency Repairs (#2623): "removed Invented Damage from U.S.S. Voyager from the game".
          return [
            s.to === 'removed'
              ? `removed ${s.card} from ${s.ship} from the game`
              : `removed ${s.card} from ${s.ship} to ${s.to === 'dilemmaPile' ? 'the bottom of the dilemma pile' : 'the discard pile'}`,
          ];
        if (s.from) return [`removed no Damage card from ${s.from}`];
        return [s.ship ? `found no Damage card on ${s.ship}` : 'removed no Damage card (not aboard a ship)'];
      },
    },
  },
};
