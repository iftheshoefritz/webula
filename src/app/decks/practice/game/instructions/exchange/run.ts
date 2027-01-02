// The run of the instruction kind `exchange` (#3230), its candidates and its records. The verb exchange of the shared
// interpreter (#2302, Glossary › exchange, p. 17): "When one card is exchanged for another, any effects that were about
// to happen to the original card are transferred to the replacement." Each side
// gives one card, read before either move; then the replacement goes to the original's place and the original to the
// replacement's, through the move primitive (`moveCards`), and the transfer applies by the original's place.
//
// The record keeps the shape each pair of places wrote before the verb, so a saved game's log, its events and its
// replays read the same: `exchangeDilemma` (the dilemma about to be overcome with the top of the dilemma pile),
// `exchangeFacedDilemma` (the dilemma about to be faced with one beneath the mission), `exchangeTop` (a hand card with
// the top of the draw deck), `exchange` (a personnel the player commands with one of the hand) and `fromDiscard` with
// `fromDeck` (cards of the discard pile with as many of the draw deck, #2303). `exchangeDiscard` (#2955) is the shape of
// a personnel present with one of the discard pile, and (#3043) with `into` of a hand card or the ability's own card with
// one of the discard pile. `exchangeTop` with `hand` (#3055) is the shape of the whole hand with as many cards of the
// bottom of the draw deck. A pair with no record shape is not
// modelled yet, and its stage is refused. `exchangedEventsOf` (`gameEvents.ts`) reads these records back as the
// exchange event.

import type { CardInstance, MoveTarget, TableState } from '../../../tableReducer';
import {
  downloadTakes,
  exchangeAffiliationOf,
  exchangeKeywordTakes,
  type ExchangePlace,
  type ExchangeSide,
  type ExchangeInstruction,
} from '../../../../../../lib/effectSteps';
import { underUnfacedOf } from '../../events/dilemmaOvercome';
import { exchangeCandidatesOf, exchangeMatches, presentPersonnelGroups, type PersonnelCandidateGroup } from '../../../personnelChoice';
import { beneathMissionCards, discardPileCards } from '../../../orders';
import type { EffectStepRecord, RecordEntry } from '../../record/entries';
import { cardName, missionName } from '../../record/entryFor';
import type { EffectStepInput, GameState } from '../../state';
import { moveCards, type MovePlace } from '../../move';
import { headquartersDestinationsOf } from '../../placeTo';
import type { PendingTrigger } from '../../pending';

/**
 * The records of the stages an exchange leads (#3230), one member for each name the kind owns. It writes `take`'s record
 * `fromDiscard` too (`exchangeRecordName`), which `game/instructions/take.ts` owns.
 */
export type ExchangeRecord =
  // An exchange (#1765): the hand's personnel and the table's; `replaced` when the table's went to the discard pile.
  | { step: 'exchange'; fromHand: string; fromTable: string; replaced?: true }
  // An exchange with the top of the draw deck (#2023, Seven of Nine Efficient Analyst): the hand card put on top. The
  // card taken into hand is not named, as a draw names none. With no `card`, the hand or the draw deck was empty.
  // With `hand` (#3055, Yelgrun Blunt Negotiator): the cards of the hand put on the bottom of the draw deck, in their
  // shuffled order, for as many from its bottom, not named either; empty, no card was exchanged. No `card` then.
  | { step: 'exchangeTop'; card?: string; hand?: string[] }
  // The faced dilemma a trigger's "about to be overcome" event named (#2170, The Trial Never Ended), by name, put on
  // top of the dilemma pile; the card it `took` from there, now beneath `mission`, overcome. None of the three when
  // the dilemma pile was empty or the dilemma had left the stack.
  | { step: 'exchangeDilemma'; card?: string; took?: string; mission?: string }
  // The dilemma the exchange of the dilemma about to be faced (`exchangeWithDualUnder`, #2302) took off the top of
  // the stack, now beneath `mission`, and the one it `took` from beneath it, now face down on top of the stack
  // (#2187), by name. None of the three with no exchange.
  | { step: 'exchangeFacedDilemma'; card?: string; took?: string; mission?: string }
  // The exchange of the trigger's card beneath `mission` with a card of the core (#2568): the `card` now in the core,
  // the one it `took` now beneath the mission. None of the three with no exchange. With `from` `drawDeckTop` (#3042):
  // the top card of the draw deck, the `card` now beneath `mission`, with the one it `took` from beneath it, now on top.
  | { step: 'exchangeBeneath'; card?: string; took?: string; mission?: string; from?: 'drawDeckTop' }
  // The exchange of a personnel present with one of the discard pile (#2955): the `card` now in the discard pile, the
  // one it `took` now in the attempt at `mission`. None of the three with no exchange. With `into` (#3043): `hand`, a
  // card of the hand with one of the discard pile, which it `took` into the hand, with no `mission`; `play`, the
  // ability's own card, whose away team or crew at `mission` the one it `took` joins, and `removed` that card when the
  // stage then removed it from the game (Borum Selfless Hero).
  | { step: 'exchangeDiscard'; card?: string; took?: string; mission?: string; into?: 'hand' | 'play'; removed?: string[] };

/**
 * The dilemmas a `beneathMission` side may take: those beneath the attempted mission, of the instruction's filter: no attempt
 * faced it this turn (`underUnfacedOf`), and a dual one.
 */
export function beneathMissionCandidatesOf(table: TableState, log: RecordEntry[], step: ExchangeInstruction): CardInstance[] {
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

/**
 * The dilemmas an exchange stage may take beneath the attempted mission (#2187, #2302): of its filter, for Telle Macet's
 * Aide those that no attempt faced this turn (`underUnfacedOf`), only the dual ones (`beneathMissionCandidatesOf`).
 */
export function faceExchangeCandidatesOf(state: Pick<GameState, 'table' | 'log'>, pending: Pick<PendingTrigger, 'stage'>): CardInstance[] {
  const lead = pending.stage.lead;
  return lead.kind === 'exchange' ? beneathMissionCandidatesOf(state.table, state.log, lead) : [];
}

/**
 * The cards a `beneathMission` side of a card title may take (#3042, Ishka Moogie's "a card beneath your {Ferenginar}"):
 * the player's own cards beneath their missions of that title (`beneathMissionCards`), of the side's test.
 */
export function topBeneathExchangeCandidatesOf(table: TableState, step: ExchangeInstruction): CardInstance[] {
  const place = step.replacement.place;
  if (place.kind !== 'beneathMission' || place.title === undefined) return [];
  const test = step.replacement.test;
  return beneathMissionCards(table, place.title).filter((c) => !test || downloadTakes({ test }, c.card));
}

/** The cards of the core a `core` side may take (#2568): those of the instruction's keyword filter. */
export const coreExchangeCandidatesOf = (table: TableState, step: ExchangeInstruction): CardInstance[] =>
  table.core.filter((c) => exchangeKeywordTakes(step, c.card));

// The attempting group (#2955): the crew of the attempting ship at a space mission, else the away team, with its place.
function attemptingGroupOf(table: TableState): { to: MoveTarget; cards: CardInstance[] } | null {
  const attempt = table.attempt;
  const slot = attempt ? table.missions[attempt.missionIndex] : undefined;
  if (!attempt || !slot) return null;
  if (attempt.shipId === undefined)
    return { to: { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'awayTeam' }, cards: slot.awayTeam };
  const ship = slot.ships.find((s) => s.id === attempt.shipId);
  return ship ? { to: { zone: 'crew', shipId: ship.id }, cards: ship.crew ?? [] } : null;
}

const isPersonnelCard = (c: CardInstance): boolean => String(c.card?.type ?? '').toLowerCase() === 'personnel';

/**
 * Whether a personnel present `original` and one of the discard pile `replacement` pass the filters of an exchange
 * (#2955): of one affiliation (`exchangeMatches`), and both playable at one headquarters mission the player commands,
 * by its play rule (`headquartersDestinationsOf`, "where they could be played").
 */
export const discardExchangeTakes = (
  table: TableState,
  step: ExchangeInstruction,
  original: CardInstance,
  replacement: CardInstance,
): boolean =>
  (step.filter ?? []).every((f) =>
    f.kind === 'sameAffiliation'
      ? exchangeMatches(replacement, original)
      : f.kind === 'sameHeadquarters'
        ? headquartersDestinationsOf(table, [original, replacement], { whereTheyCouldBePlayed: true }).some(
            (d) => d.kind === 'headquarters',
          )
        : true,
  );

/**
 * The two sides of an exchange of a personnel present with one of the discard pile (#2955): the unstopped personnel of
 * the attempting group, and the personnel of the discard pile (`discardPileCards`), each with a card of the other side
 * that passes the filters (`discardExchangeTakes`). Both empty with no attempt.
 */
export function discardExchangeCandidatesOf(
  table: TableState,
  step: ExchangeInstruction,
): { present: CardInstance[]; discard: CardInstance[] } {
  const present = (attemptingGroupOf(table)?.cards ?? []).filter((c) => isPersonnelCard(c) && !c.stopped);
  const discard = discardPileCards(table).filter(isPersonnelCard);
  return {
    present: present.filter((p) => discard.some((d) => discardExchangeTakes(table, step, p, d))),
    discard: discard.filter((d) => present.some((p) => discardExchangeTakes(table, step, p, d))),
  };
}

// The cards of a side's place that pass its test (#3043): every card with no test.
const sideTakes = (side: ExchangeSide, card: CardInstance): boolean => !side.test || downloadTakes({ test: side.test }, card.card);

/**
 * The two sides of an exchange of a hand card with one of the discard pile (#3043, Ke Hovath The Sirah): the cards of the
 * hand and of the discard pile (`discardPileCards`) that pass their side's test, each side empty when the other is.
 */
export function handDiscardExchangeCandidatesOf(
  table: TableState,
  step: ExchangeInstruction,
): { hand: CardInstance[]; discard: CardInstance[] } {
  const hand = table.hand.filter((c) => sideTakes(step.original, c));
  const discard = discardPileCards(table).filter((c) => sideTakes(step.replacement, c));
  return hand.length && discard.length ? { hand, discard } : { hand: [], discard: [] };
}

/**
 * The cards of the discard pile an exchange of the ability's own card `source` may take (#3043, Borum Selfless Hero):
 * those that pass the replacement's test, never the source; none while the source is in no away team or crew, unstopped.
 */
export const thisDiscardExchangeCandidatesOf = (
  table: TableState,
  step: ExchangeInstruction,
  source: string | undefined,
): CardInstance[] =>
  presentPersonnelGroups(table, source).length
    ? discardPileCards(table).filter((c) => c.id !== source && sideTakes(step.replacement, c))
    : [];

// The away team or crew of a group of `personnelCandidateGroups`, by its key.
const groupTarget = (group: PersonnelCandidateGroup): MoveTarget =>
  group.key.startsWith('crew-')
    ? { zone: 'crew', shipId: group.key.slice('crew-'.length) }
    : { zone: 'missionPile', missionIndex: Number(group.key.slice('awayTeam-'.length)), pile: 'awayTeam' };

// The mission of an away team or a crew's ship, by name.
function groupMissionName(table: TableState, group: MoveTarget): string {
  if (typeof group === 'string') return '';
  if (group.zone === 'missionPile') return missionName(table, group.missionIndex);
  if (group.zone !== 'crew') return '';
  const shipId = group.shipId;
  const slot = table.missions.findIndex((m) => m.ships.some((sh) => sh.id === shipId));
  return slot >= 0 ? missionName(table, slot) : '';
}

// The slot whose `underMission` holds the card `id`, or -1.
const slotBeneath = (table: TableState, id: string): number => table.missions.findIndex((m) => m.underMission.some((c) => c.id === id));

/** The name a record gives an exchange stage: the shape its pair of places wrote before the verb. */
export const exchangeRecordName = (step: ExchangeInstruction): ExchangeRecord['step'] | 'fromDiscard' =>
  step.original.place.kind === 'sourceCard' ||
  (step.original.place.kind === 'drawDeckTop' && step.replacement.place.kind === 'beneathMission')
    ? 'exchangeBeneath'
    : step.original.place.kind === 'eventDilemma'
      ? step.replacement.place.kind === 'dilemmaPileTop'
        ? 'exchangeDilemma'
        : 'exchangeFacedDilemma'
      : step.original.place.kind === 'hand' && step.replacement.place.kind === 'discardPile'
        ? 'exchangeDiscard'
        : step.original.place.kind === 'hand'
          ? 'exchangeTop'
          : step.original.place.kind === 'discardPile'
            ? 'fromDiscard'
            : step.replacement.place.kind === 'discardPile'
              ? 'exchangeDiscard'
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
      // Of a mission of a card title (#3042), the slot its card came from (`sourceSlot`); else the attempted mission.
      if (place.title !== undefined)
        return sourceSlot !== undefined && sourceSlot >= 0
          ? { to: { zone: 'missionPile', missionIndex: sourceSlot, pile: 'underMission' } }
          : null;
      return under ? { to: under } : null;
    case 'dilemmaPileTop':
      return { to: 'dilemmaPile', position: 'top' };
    case 'drawDeckTop':
      return { to: 'drawDeck', position: 'top' };
    case 'drawDeckBottom':
      return { to: 'drawDeck', position: 'bottom' };
    case 'hand':
      return { to: 'hand' };
    case 'commandedPersonnel':
    case 'thisCard':
      return group ? { to: group } : null;
    case 'discardPile':
      return { to: 'discard' };
    case 'drawDeck':
      return { to: 'drawDeck' };
  }
}

/**
 * Runs an exchange stage on `table`: the table after it and its record, or null when the input does not fit. `used` is
 * the trigger entry of a trigger's stage, which names the event's dilemma, and `source` the ability's own card. With no
 * card on a side the stage has no effect and records so.
 */
export function runExchange(
  table: TableState,
  log: RecordEntry[],
  used: RecordEntry | undefined,
  step: ExchangeInstruction,
  input: EffectStepInput,
  source?: string,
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
  } else if (pair === 'drawDeckTop>beneathMission') {
    // Ishka Moogie (#3042): the top card of the draw deck, examined, with one of the player's cards beneath their mission
    // of the side's title (`ids`). With no top card or no card beneath, none; else exactly one.
    const candidates = topBeneathExchangeCandidatesOf(table, step);
    const ids = Array.isArray(input.ids) ? input.ids : [];
    if (ids.length !== (candidates.length && table.drawDeck.length ? 1 : 0)) return null;
    if (ids.length === 1) {
      if (!candidates.some((c) => c.id === ids[0])) return null;
      sourceSlot = slotBeneath(table, ids[0]);
      original = [table.drawDeck[0].id];
      replacement = [ids[0]];
    }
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
  } else if (pair === 'hand>drawDeckBottom' && step.original.all) {
    // Yelgrun Blunt Negotiator (#3055): the whole hand in the shuffled order the page rolled (`order`, else as it lies),
    // for as many cards of the bottom of the draw deck, read before either move, so no card of the hand comes back:
    // "exchange" (Glossary › exchange, p. 17). With fewer cards in the deck, only as many of the hand as it holds.
    const hand = table.hand.map((c) => c.id);
    const order = Array.isArray(input.order) ? input.order : hand;
    if (order.length !== hand.length || !hand.every((id) => order.includes(id))) return null;
    const n = Math.min(hand.length, table.drawDeck.length);
    original = order.slice(0, n);
    replacement = table.drawDeck.slice(table.drawDeck.length - n).map((c) => c.id);
  } else if (pair === 'commandedPersonnel>hand') {
    const { hand, groups } = exchangeCandidatesOf(table, affiliation);
    const from = groups.find((g) => g.cards.some((c) => c.id === input.tableId));
    const fromHand = hand.find((c) => c.id === input.handId);
    const onTable = from?.cards.find((c) => c.id === input.tableId);
    if (!from || !fromHand || !onTable || !exchangeMatches(fromHand, onTable.card, affiliation)) return null;
    original = [onTable.id];
    replacement = [fromHand.id];
    group = groupTarget(from);
  } else if (pair === 'commandedPersonnel>discardPile') {
    // Orb of Prophecy and Change (#2955): a personnel of the attempting group (`tableId`) and one of the discard pile
    // (`ids`), or neither, for a stage with no pair to take.
    const ids = Array.isArray(input.ids) ? input.ids : [];
    if (ids.length > 0 || input.tableId !== undefined) {
      const attempting = attemptingGroupOf(table);
      const onTable = attempting?.cards.find((c) => c.id === input.tableId);
      const fromDiscard = discardPileCards(table).find((c) => c.id === ids[0]);
      const { present, discard } = discardExchangeCandidatesOf(table, step);
      if (
        ids.length !== 1 ||
        !attempting ||
        !onTable ||
        !fromDiscard ||
        !present.includes(onTable) ||
        !discard.includes(fromDiscard) ||
        !discardExchangeTakes(table, step, onTable, fromDiscard)
      )
        return null;
      original = [onTable.id];
      replacement = [fromDiscard.id];
      group = attempting.to;
    }
  } else if (pair === 'hand>discardPile') {
    // Ke Hovath The Sirah (#3043): a card of the hand (`handId`) and one of the discard pile (`ids`), or neither.
    const ids = Array.isArray(input.ids) ? input.ids : [];
    if (ids.length > 0 || input.handId !== undefined) {
      const { hand, discard } = handDiscardExchangeCandidatesOf(table, step);
      const fromHand = hand.find((c) => c.id === input.handId);
      const fromDiscard = discard.find((c) => c.id === ids[0]);
      if (ids.length !== 1 || !fromHand || !fromDiscard) return null;
      original = [fromHand.id];
      replacement = [fromDiscard.id];
    }
  } else if (pair === 'thisCard>discardPile') {
    // Borum Selfless Hero (#3043): the ability's own card in its away team or crew, and one of the discard pile (`ids`),
    // or none, only for a stage with no card to take: the exchange is no "may".
    const ids = Array.isArray(input.ids) ? input.ids : [];
    if (ids.length !== Math.min(1, thisDiscardExchangeCandidatesOf(table, step, source).length)) return null;
    if (ids.length === 1) {
      const from = presentPersonnelGroups(table, source)[0];
      if (!from || !source || !thisDiscardExchangeCandidatesOf(table, step, source).some((c) => c.id === ids[0])) return null;
      original = [source];
      replacement = [ids[0]];
      group = groupTarget(from);
    }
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
    case 'drawDeckTop>beneathMission':
      return {
        table: next,
        record: {
          step: 'exchangeBeneath',
          from: 'drawDeckTop',
          ...(went
            ? { card: cardName(table, original[0]), took: cardName(table, replacement[0]), mission: missionName(table, sourceSlot!) }
            : {}),
        },
      };
    case 'hand>drawDeckTop':
      return { table: next, record: { step: 'exchangeTop', ...(went ? { card: cardName(table, original[0]) } : {}) } };
    case 'hand>drawDeckBottom':
      return { table: next, record: { step: 'exchangeTop', hand: names(original) } };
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
    case 'hand>discardPile':
      return {
        table: next,
        record: {
          step: 'exchangeDiscard',
          into: 'hand',
          ...(went ? { card: cardName(table, original[0]), took: cardName(table, replacement[0]) } : {}),
        },
      };
    case 'thisCard>discardPile':
      return {
        table: next,
        record: {
          step: 'exchangeDiscard',
          into: 'play',
          ...(went
            ? { card: cardName(table, original[0]), took: cardName(table, replacement[0]), mission: groupMissionName(table, group!) }
            : {}),
        },
      };
    case 'commandedPersonnel>discardPile':
      return {
        table: next,
        record: {
          step: 'exchangeDiscard',
          ...(went ? { card: cardName(table, original[0]), took: cardName(table, replacement[0]), ...mission } : {}),
        },
      };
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
