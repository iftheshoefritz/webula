// The verb exchange of the shared interpreter (#2302, Glossary › exchange, p. 17): "When one card is exchanged for
// another, any effects that were about to happen to the original card are transferred to the replacement." Each side
// gives one card, read before either move; then the replacement goes to the original's place and the original to the
// replacement's, through the move primitive (`moveCards`), and the transfer applies by the original's place.
//
// The record keeps the shape each pair of places wrote before the verb, so a saved game's log, its events and its
// replays read the same: `exchangeDilemma` (the dilemma about to be overcome with the top of the dilemma pile),
// `exchangeFacedDilemma` (the dilemma about to be faced with one beneath the mission), `exchangeTop` (a hand card with
// the top of the draw deck), `exchange` (a personnel the player commands with one of the hand) and `fromDiscard` with
// `fromDeck` (cards of the discard pile with as many of the draw deck, #2303). A pair with no record shape is not
// modelled yet, and its stage is refused. `exchangedEventsOf` (`gameEvents.ts`) reads these records back as the
// exchange event.

import type { CardInstance, MoveTarget, TableState } from '../tableReducer';
import { exchangeAffiliationOf, exchangeKeywordTakes, type ExchangePlace, type ExchangeStep } from '../../../../lib/effectSteps';
import { underUnfacedOf } from '../gameEvents';
import { exchangeCandidatesOf, exchangeMatches } from '../personnelChoice';
import { discardPileCards } from '../orders';
import type { EffectRecordStepName, EffectStepRecord, RecordEntry } from './record/entries';
import { cardName, missionName } from './record/entryFor';
import type { EffectStepInput } from './state';
import { moveCards, type MovePlace } from './move';

/**
 * The dilemmas a `beneathMission` side may take: those beneath the attempted mission, of the step's filter: no attempt
 * faced it this turn (`underUnfacedOf`), and a dual one.
 */
export function beneathMissionCandidatesOf(table: TableState, log: RecordEntry[], step: ExchangeStep): CardInstance[] {
  const attempt = table.attempt;
  if (!attempt) return [];
  const filter = step.filter ?? [];
  const under = table.missions[attempt.missionIndex]?.underMission ?? [];
  if (!filter.some((f) => f.kind === 'notFacedThisTurn' || f.kind === 'dual')) return under;
  const unfaced = filter.some((f) => f.kind === 'notFacedThisTurn')
    ? underUnfacedOf(table, log)
    : under.map((c) => ({ id: c.id, dilemmaType: String(c.card?.dilemmatype ?? '').toLowerCase() }));
  const ids = new Set(unfaced.filter((c) => !filter.some((f) => f.kind === 'dual') || c.dilemmaType === 'd').map((c) => c.id));
  return under.filter((c) => ids.has(c.id));
}

/** The cards of the core a `core` side may take (#2568): those of the step's keyword filter. */
export const coreExchangeCandidatesOf = (table: TableState, step: ExchangeStep): CardInstance[] =>
  table.core.filter((c) => exchangeKeywordTakes(step, c.card));

// The slot whose `underMission` holds the card `id`, or -1.
const slotBeneath = (table: TableState, id: string): number => table.missions.findIndex((m) => m.underMission.some((c) => c.id === id));

/** The name a record gives an exchange stage: the shape its pair of places wrote before the verb. */
export const exchangeRecordName = (step: ExchangeStep): EffectRecordStepName =>
  step.original.place.kind === 'sourceCard'
    ? 'exchangeBeneath'
    : step.original.place.kind === 'eventDilemma'
      ? step.replacement.place.kind === 'dilemmaPileTop'
        ? 'exchangeDilemma'
        : 'exchangeFacedDilemma'
      : step.original.place.kind === 'hand'
        ? 'exchangeTop'
        : step.original.place.kind === 'discardPile'
          ? 'fromDiscard'
          : 'exchange';

/** The dilemma a trigger's event names, and what was about to happen to it: faced next, or overcome. */
interface EventDilemma {
  id: string;
  about: 'face' | 'overcome';
}

// The trigger entry's dilemma: the one about to be overcome (`eventDilemma`), else the one about to be faced
// (`dilemmaId`).
function eventDilemmaOf(used: RecordEntry | undefined): EventDilemma | undefined {
  if (used?.kind !== 'triggerUsed') return undefined;
  if (used.eventDilemma !== undefined) return { id: used.eventDilemma, about: 'overcome' };
  return used.dilemmaId !== undefined ? { id: used.dilemmaId, about: 'face' } : undefined;
}

/** Where a card goes to take `place`, for a card coming from elsewhere; null where the place takes no card. */
function placeTarget(
  table: TableState,
  place: ExchangePlace,
  event: EventDilemma | undefined,
  group: MoveTarget | undefined,
  sourceSlot?: number,
): MovePlace | null {
  const attempt = table.attempt;
  const under: MoveTarget | null = attempt ? { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'underMission' } : null;
  switch (place.kind) {
    case 'sourceCard':
      // The slot the source lies beneath, read before either move (`sourceSlot`).
      return sourceSlot !== undefined && sourceSlot >= 0
        ? { to: { zone: 'missionPile', missionIndex: sourceSlot, pile: 'underMission' } }
        : null;
    case 'core':
      return { to: 'core' };
    case 'eventDilemma':
      // The transfer: the replacement is about to be faced, on top of the stack face down, or it is overcome, beneath
      // the attempted mission.
      if (!event || !under) return null;
      return event.about === 'face' ? { to: 'dilemmaStack', position: 'top', face: 'down' } : { to: under };
    case 'beneathMission':
      return under ? { to: under } : null;
    case 'dilemmaPileTop':
      return { to: 'dilemmaPile', position: 'top' };
    case 'drawDeckTop':
      return { to: 'drawDeck', position: 'top' };
    case 'hand':
      return { to: 'hand' };
    case 'commandedPersonnel':
      return group ? { to: group } : null;
    case 'discardPile':
      return { to: 'discard' };
    case 'drawDeck':
      return { to: 'drawDeck' };
  }
}

/**
 * Runs an exchange stage on `table`: the table after it and its record, or null when the input does not fit. `used` is
 * the trigger entry of a trigger's stage, which names the event's dilemma. With no card on a side the stage has no
 * effect and records so.
 */
export function runExchange(
  table: TableState,
  log: RecordEntry[],
  used: RecordEntry | undefined,
  step: ExchangeStep,
  input: EffectStepInput,
): { table: TableState; record: EffectStepRecord } | null {
  const pair = `${step.original.place.kind}>${step.replacement.place.kind}`;
  const attempt = table.attempt;
  const mission = attempt ? { mission: missionName(table, attempt.missionIndex) } : {};
  const affiliation = exchangeAffiliationOf(step);
  const event = step.original.place.kind === 'eventDilemma' ? eventDilemmaOf(used) : undefined;
  if (step.original.place.kind === 'eventDilemma' && used?.kind !== 'triggerUsed') return null;

  // The cards of the two sides, or none, before either move.
  let original: string[] = [];
  let replacement: string[] = [];
  // The away team or crew a commanded personnel leaves, which the replacement joins.
  let group: MoveTarget | undefined;
  // The slot the trigger's own card lies beneath (#2568).
  let sourceSlot: number | undefined;
  if (pair === 'sourceCard>core') {
    // The trigger's card while it is still beneath a mission, and 0 or 1 card of the core of the filter (`ids`).
    if (used?.kind !== 'triggerUsed') return null;
    const ids = Array.isArray(input.ids) ? input.ids : [];
    const candidates = coreExchangeCandidatesOf(table, step);
    if (ids.length > 1 || !ids.every((id) => candidates.some((c) => c.id === id))) return null;
    sourceSlot = slotBeneath(table, used.target.source);
    original = sourceSlot >= 0 ? [used.target.source] : [];
    replacement = ids.slice(0, 1);
  } else if (pair === 'eventDilemma>dilemmaPileTop' || pair === 'eventDilemma>beneathMission') {
    if (pair === 'eventDilemma>beneathMission') {
      const ids = Array.isArray(input.ids) ? input.ids : [];
      const candidates = beneathMissionCandidatesOf(table, log, step);
      if (ids.length > 1 || !ids.every((id) => candidates.some((c) => c.id === id))) return null;
      replacement = ids.slice(0, 1);
    } else replacement = table.dilemmaPile.slice(0, 1).map((c) => c.id);
    // The dilemma about to be faced while it is still on top of the stack, about to be overcome while in the stack.
    const where = event?.about === 'face' ? table.dilemmaStack.slice(0, 1) : table.dilemmaStack;
    original = attempt && event && where.some((c) => c.id === event.id) ? [event.id] : [];
  } else if (pair === 'hand>drawDeckTop') {
    // With an empty hand or draw deck the stage takes no pick.
    if (table.hand.length === 0 || table.drawDeck.length === 0) {
      if (input.handId !== undefined) return null;
    } else {
      const picked = table.hand.find((c) => c.id === input.handId);
      if (!picked) return null;
      original = [picked.id];
      replacement = [table.drawDeck[0].id];
    }
  } else if (pair === 'commandedPersonnel>hand') {
    const { hand, groups } = exchangeCandidatesOf(table, affiliation);
    const from = groups.find((g) => g.cards.some((c) => c.id === input.tableId));
    const fromHand = hand.find((c) => c.id === input.handId);
    const onTable = from?.cards.find((c) => c.id === input.tableId);
    if (!from || !fromHand || !onTable || !exchangeMatches(fromHand, onTable.card, affiliation)) return null;
    original = [onTable.id];
    replacement = [fromHand.id];
    group = from.key.startsWith('crew-')
      ? { zone: 'crew', shipId: from.key.slice('crew-'.length) }
      : { zone: 'missionPile', missionIndex: Number(from.key.slice('awayTeam-'.length)), pile: 'awayTeam' };
  } else if (pair === 'discardPile>drawDeck') {
    // Observation Drone (#2282): 0 to `upTo` cards of the discard pile (`ids`), and as many of the draw deck (`deckIds`).
    if (!Array.isArray(input.ids) || !Array.isArray(input.deckIds)) return null;
    const ids = [...new Set(input.ids)];
    const deckIds = [...new Set(input.deckIds)];
    const allowed = new Set(discardPileCards(table).map((c) => c.id));
    if (ids.length !== input.ids.length || ids.length > (step.original.upTo ?? 1) || !ids.every((id) => allowed.has(id))) return null;
    if (
      deckIds.length !== input.deckIds.length ||
      deckIds.length !== ids.length ||
      !deckIds.every((id) => table.drawDeck.some((c) => c.id === id))
    )
      return null;
    original = ids;
    replacement = deckIds;
  } else return null;

  let next = table;
  const went = original.length > 0 && replacement.length > 0;
  if (went) {
    const toOriginal = placeTarget(table, step.original.place, event, group, sourceSlot);
    const toReplacement =
      step.originalTo === 'discard' ? { to: 'discard' as const } : placeTarget(table, step.replacement.place, event, group, sourceSlot);
    if (!toOriginal || !toReplacement) return null;
    const took = moveCards(table, replacement, toOriginal);
    const put = took && moveCards(took, original, toReplacement);
    if (!put) return null;
    next = transferred(put, original[0], event);
  }
  const names = (ids: string[]) => ids.map((id) => cardName(table, id));
  switch (pair) {
    case 'eventDilemma>dilemmaPileTop':
      return {
        table: next,
        record: {
          step: 'exchangeDilemma',
          ...(went ? { card: cardName(table, original[0]), took: cardName(table, replacement[0]), ...mission } : {}),
        },
      };
    case 'eventDilemma>beneathMission':
      return {
        table: next,
        record: {
          step: 'exchangeFacedDilemma',
          ...(went ? { card: cardName(table, original[0]), took: cardName(table, replacement[0]), ...mission } : {}),
        },
      };
    case 'hand>drawDeckTop':
      return { table: next, record: { step: 'exchangeTop', ...(went ? { card: cardName(table, original[0]) } : {}) } };
    case 'sourceCard>core':
      return {
        table: next,
        record: {
          step: 'exchangeBeneath',
          ...(went
            ? { card: cardName(table, original[0]), took: cardName(table, replacement[0]), mission: missionName(table, sourceSlot!) }
            : {}),
        },
      };
    case 'discardPile>drawDeck':
      return { table: next, record: { step: 'fromDiscard', cards: names(original), fromDeck: names(replacement) } };
    default:
      return {
        table: next,
        record: {
          step: 'exchange',
          fromHand: cardName(table, replacement[0]),
          fromTable: cardName(table, original[0]),
          ...(step.originalTo === 'discard' ? { replaced: true as const } : {}),
        },
      };
  }
}

// The rest of the transfer, on the attempt: a dilemma about to be faced leaves the attempt's revealed dilemmas with its
// snapshot, so its cost no longer counts and the replacement is revealed afresh; for a dilemma about to be overcome the
// Resolve ends there, so its snapshot is resolved. The replacement gets no "about to be overcome" offer of its own (the
// owner's answer 5 on #2087): it is beneath the mission at once.
function transferred(table: TableState, original: string, event: EventDilemma | undefined): TableState {
  const attempt = table.attempt;
  if (!event || !attempt) return table;
  if (event.about === 'face') {
    const { revealSnapshot: _dropped, ...rest } = attempt;
    return { ...table, attempt: { ...rest, botRevealed: (rest.botRevealed ?? []).filter((id) => id !== original) } };
  }
  const snapshot = attempt.revealSnapshot;
  return snapshot?.dilemmaId === original && !snapshot.resolved
    ? { ...table, attempt: { ...attempt, revealSnapshot: { ...snapshot, resolved: true } } }
    : table;
}
