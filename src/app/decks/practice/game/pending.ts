// The effect in progress (#2219): the pending "when you play" effect, order and trigger, and the stage the
// player must act on. `gameReducer` gates the turn on them. Each reader reads its effect
// from `table.effect` (#2220) and walks no record.

import { cardDisplayName } from '../../../../lib/cardCount';
import { CardInstance, findInstanceAnywhere, resolvingTop, TableState } from '../tableReducer';
import { resolvingPlayEntryOf, resolvingTopRecord, withPlaysInProgress } from './effectInProgress';
import type { GameState } from './state';
import { beneathMissionCandidatesOf } from './exchange';
import { shownCardsOf } from './show';
import { handPlaceCandidates } from './place';
import { mayBegin } from './combat';
import { type ResolveModel, resolveModelOn, resolveStagesOf } from '../../../../lib/resolveModels';
import { PlayConditionState, PlayModel, type PlayedAt, playConditionOf, playModelOf, playStagesOf } from '../../../../lib/playModels';
import { OrderModel, orderModelOf, orderStagesOf } from '../../../../lib/orderModels';
import { inPlayRowOf } from '../keptAffiliation';
import type { CostBound } from '../../../../lib/effectSteps';
import { chooseOnePayable, costPayable, orderCardsOf, OrderCard, scopedUnstopCandidates } from '../orders';
import {
  downloadPlaceShips,
  DownloadTo,
  EffectStage,
  Instruction,
  stagesOf,
  unchosenTypeTakes,
  withPlayedSpecies,
  withDiscardedAffiliation,
  withSubjectAffiliation,
  withCorrespondence,
  withUsedSkills,
  withCardsOnThisCost,
  withCardsInHandCost,
  withRevealedTitles,
  withNamedSkill,
  type DownloadOf,
  type DownloadedCard,
  type UnstopInstruction,
} from '../../../../lib/effectSteps';
import { botDeckRowsOf, botTriggerRowsFor, triggerRowsOf, type TriggerRow } from '../../../../lib/triggers';
import { botPileTriggerTitles } from '../../../../lib/dilemmaBot/botPiles';
import { playOffersOf, sameTriggerTarget } from '../triggers';
import { costFactsOf } from '../costFacts';
import {
  type BotDeckUse,
  type ChargeTarget,
  type EffectStepRecord,
  type RecordEntry,
  type RecordPlace,
  type OrderCostRecord,
  type PlayEffectStepRecord,
  type TriggerTarget,
  entrySegment,
  isIndex,
  isPlayEffectRecord,
  isTriggerTarget,
  isNames,
} from './record/entries';
import { cardName, missionName } from './record/entryFor';
import { commandedCardsOf, eventPlayedCardOf } from './select';
import { abilityUsable, entryCharges, tableLimits, turnCounters } from './record/facts';

// The stage of the top resolving card's resolve model (#1739, #1863, #2594), from its own record on the table, so an
// undo and a reload agree. Null when nothing resolves, the card has no model, or every stage is done.
export function resolveStageOf(state: { table: TableState; log: RecordEntry[] }): EffectStage | null {
  return resolveProgressOf(state)?.stage ?? null;
}

// The resolve in progress of the top card (#2594): its model, its stage, and the options its `chooseOne` stages picked
// (#2530, Tacking Into the Wind), read from its stage records as an order's are (`orderChoicesOf`). A card beneath the
// top keeps its record and is not read.
function resolveProgressOf(state: {
  table: TableState;
  log: RecordEntry[];
}): { name: string; model: ResolveModel; stage: EffectStage; choices: number[]; records: EffectStepRecord[] } | null {
  const own = resolvingTopRecord(state.table);
  // An interrupt its order or trigger drives (#2595) resolves by that effect's stages, not a resolve model.
  if (!own || own.driver) return null;
  const name = cardName(state.table, own.id);
  // Field Studies (#2548): a model of the bot's dilemma pile resolves by hand outside a bot game.
  const model = resolveModelOn(name, state.table.opponent);
  if (!model) return null;
  const records = own.steps;
  const choices = orderChoicesOf(records);
  const stage = resolveStagesOf(model, choices)[records.length];
  return stage ? { name, model, stage, choices, records } : null;
}

/**
 * The card the resolve's latest discard from the hand took (#2531, Disruptive Presence's "that discarded personnel"):
 * the first card its `discard` record names, found in the discard pile, where the discard put it. Null with no resolve
 * in progress or no such discard.
 */
export function resolveDiscardedOf(state: { table: TableState; log: RecordEntry[] }): DownloadedCard | null {
  const records = resolveProgressOf(state)?.records ?? [];
  const name = [...records].reverse().flatMap((r) => (r.step === 'discard' && 'cards' in r && isNames(r.cards) ? r.cards : []))[0];
  if (!name) return null;
  return [...state.table.discard].reverse().find((c) => cardName(state.table, c.id) === name)?.card ?? null;
}

// The effect a stage applies to (#1863): the resolving event when one resolves, as the page shows it, otherwise
// a pending ability of a card, and its current stage. The pending abilities are tried in turn
// (`PENDING_ABILITIES`): the order in progress (#1866, the orders segment), then the "when you play" effect (play
// and draw). A new kind of ability, such as a trigger, joins that list with its own `pending` reader.
export type EffectSubject =
  | { kind: 'resolving'; event: CardInstance; name: string; stage: EffectStage; last: boolean; choices: number[] }
  | { kind: 'play'; pending: PendingPlayEffect; stage: EffectStage }
  | { kind: 'order'; pending: PendingOrder; stage: EffectStage }
  | { kind: 'trigger'; pending: PendingTrigger; stage: EffectStage };

// What `runStage` runs: an effect's stage, a stage of a mission's spend of counters (#2098) at the mission `slot`, or
// the instructions of a state effect (#3099, `stateEffects.ts`) of the card `id`. Here, not in `runStage.ts`, so that a
// game half reads it from `StageRun.subject` (#3222).
export type StageSubject =
  EffectSubject | { kind: 'spend'; slot: number; stage: EffectStage } | { kind: 'state'; id: string; stage: EffectStage };

/** The card whose ability the stage is (#3222): the trigger's source or the order's card; none for another subject. */
export const abilityCardOf = (subject: StageSubject): string | undefined =>
  subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined;

/**
 * The records of the effect a stage belongs to, before the stage (#2649): a combat's result and end read its begin. Here,
 * beside `StageSubject`, so that `runStage` and a game half (`game/instructions/combat.ts`) read it.
 */
export function recordsSoFar(table: TableState, subject: StageSubject): EffectStepRecord[] {
  if (subject.kind === 'order' || subject.kind === 'trigger' || subject.kind === 'play') return subject.pending.steps;
  if (subject.kind === 'resolving') return resolvingTopRecord(table)?.steps ?? [];
  return [];
}

type PendingSubjectReader = (state: { table: TableState; log: RecordEntry[] }) => EffectSubject | null;

const PENDING_ABILITIES: PendingSubjectReader[] = [
  (state) => {
    const pending = pendingOrderOf(state);
    return pending ? { kind: 'order', pending, stage: pending.stage } : null;
  },
  (state) => {
    const pending = pendingPlayEffectOf(state);
    return pending ? { kind: 'play', pending, stage: pending.stage } : null;
  },
  (state) => {
    const pending = pendingTriggerOf(state);
    return pending ? { kind: 'trigger', pending, stage: pending.stage } : null;
  },
];

export function effectSubjectOf(state: { table: TableState; log: RecordEntry[] }): EffectSubject | null {
  const event = resolvingTop(state.table);
  // The response window of the top card's play comes before its text (#2596): a response taken to it whose trigger is
  // in progress is the subject, and while an offer of the play stands there is none, so the offers show.
  const answering = event ? answeringTriggerOf(state) : null;
  if (answering) return { kind: 'trigger', pending: answering, stage: answering.stage };
  if (event && playOffersOf(state).length) return null;
  // An interrupt at the top that its use's order or trigger drives (#2595): the subject is that order or trigger.
  const driver = resolvingTopRecord(state.table)?.driver;
  if (event && driver?.kind === 'order') {
    const pending = pendingOrderOf(state);
    return pending && pending.entry === driver.entry ? { kind: 'order', pending, stage: pending.stage } : null;
  }
  if (event && driver?.kind === 'trigger') {
    const pending = pendingTriggerOf(state);
    return pending && sameTriggerTarget(pending.target, driver.target) ? { kind: 'trigger', pending, stage: pending.stage } : null;
  }
  if (event) {
    const progress = resolveProgressOf(state);
    if (!progress) return null;
    const { name, model, stage, choices } = progress;
    // A choice not made yet ends the stages (`stagesOf`), so `last` holds for a `chooseOne` stage until its pick is
    // known: `effectStepState` reads the stages again with the pick.
    return { kind: 'resolving', event, name, stage, choices, last: stage.index === resolveStagesOf(model, choices).length - 1 };
  }
  // A trigger taken while an order waits (#2726, a ship that joins the order's engagement) runs before the order goes on.
  const order = pendingOrderOf(state);
  const trigger = order ? pendingTriggerOf(state) : null;
  if (order && trigger && trigger.entry > order.entry) return { kind: 'trigger', pending: trigger, stage: trigger.stage };
  for (const read of PENDING_ABILITIES) {
    const subject = read(state);
    if (subject) return subject;
  }
  return null;
}

// The trigger in progress that a response to the top resolving card's play started (#2596), or null: it runs before the
// card's text, and the window of the play stands until it ends.
function answeringTriggerOf(state: { table: TableState; log: RecordEntry[] }): PendingTrigger | null {
  const at = resolvingPlayEntryOf(state.table);
  const pending = at === undefined ? null : pendingTriggerOf(state);
  return pending && pending.target.entry === at ? pending : null;
}

/**
 * Whether the top resolving card waits for the responses to its play (#2596): an offer of its play stands, or a response
 * taken to it is still in progress. Its text does not resolve then: no stage, no Resolved, and an interrupt that nothing
 * drives does not leave yet.
 */
export const playWindowOpen = (state: { table: TableState; log: RecordEntry[] }): boolean =>
  !!resolvingTop(state.table) && (!!answeringTriggerOf(state) || playOffersOf(state).length > 0);

// A "when you play" effect waiting for the player (#1800): the play at `target`, its card `id` where it stands
// on the table, its model, its condition, the steps the record holds and the step that comes next.
export interface PendingPlayEffect {
  target: ChargeTarget;
  id: string;
  instance: CardInstance;
  name: string;
  model: PlayModel;
  condition: PlayConditionState | null;
  steps: PlayEffectStepRecord[];
  /** The stage that comes next (#1863). */
  stage: EffectStage;
  /** Where the played card stands, which the condition reads, and an `instead` draw count of a stage (#2874). */
  at: PlayedAt;
}

// The played card on the table (#1800): in an away team, a crew or a ship row, or placed on a mission card (#1789), by
// its name, the one at the place the play logged first.
export function playedCardOnTable(table: TableState, name: string, to: RecordPlace): CardInstance | null {
  const found: { instance: CardInstance; here: boolean }[] = [];
  table.missions.forEach((slot, i) => {
    const mission = missionName(table, i);
    const named = (c: CardInstance) => !!c.card && cardDisplayName(c.card) === name;
    const missionCard = slot.mission?.card ? cardDisplayName(slot.mission.card) : '';
    (slot.mission?.placedOn ?? [])
      .filter(named)
      .forEach((instance) => found.push({ instance, here: to.kind === 'on' && to.card === missionCard }));
    slot.awayTeam.filter(named).forEach((instance) => found.push({ instance, here: to.kind === 'awayTeam' && to.mission === mission }));
    slot.ships.forEach((ship) => {
      if (named(ship)) found.push({ instance: ship, here: to.kind === 'shipRow' && to.mission === mission });
      const shipName = ship.card ? cardDisplayName(ship.card) : '';
      (ship.crew ?? []).filter(named).forEach((instance) => found.push({ instance, here: to.kind === 'crew' && to.ship === shipName }));
    });
  });
  // An event that plays in the core (#2696, Holding Cell's "When you play this event, name a personnel").
  const named = (c: CardInstance) => !!c.card && cardDisplayName(c.card) === name;
  table.core.filter(named).forEach((instance) => found.push({ instance, here: to.kind === 'core' }));
  return (found.find((f) => f.here) ?? found[0])?.instance ?? null;
}

// The counters the player has left in the current turn, as the counters strip shows them; below 0 when over the limit.
export const countersLeftOf = ({ table, log }: { table: TableState; log: RecordEntry[] }): number => {
  const { grants, caps, choices } = tableLimits(table);
  const { spent, limit } = turnCounters(log, table.turn, grants, caps, choices);
  return limit - spent;
};

// The pending "when you play" effect (#1800), read from `table.effect.plays` (#2220): the latest play of the current
// turn's play and draw, when its card has a model, its record does not hold every step yet, and the card still stands
// in an away team, a crew or a ship row, on a mission card, or in the core (#2696). `withPlaysRecorded` adds each play and takes out a
// cancelled one (`playCancelled`), `withPlayEffectSteps` advances it, and the end of the segment clears the plays
// (`withEffectEnds`), so a later play and a Cancel of the play end it, and a Cancel of a later play brings it back.
// The Enterprise's choice (#1811) is a counted fact of the charge, read from the record. Null otherwise.
export function pendingPlayEffectOf(state: { table: TableState; log: RecordEntry[] }): PendingPlayEffect | null {
  const pending = latestPlayEffectOf(state);
  return pending?.model.conditionAtPlay && pending.condition?.status === 'notMet' ? null : pending;
}

/**
 * The state with the condition of the latest play kept on its record, for a model whose condition is read as the card is
 * played (#3111, `conditionAtPlay`), so a later change of the table neither offers the effect nor takes it back.
 */
export function withPlayConditionKept(state: GameState): GameState {
  const plays = state.table.effect?.plays;
  const play = plays?.at(-1);
  if (!plays || !play || play.condition || !playModelOf(play.card)?.conditionAtPlay) return state;
  const condition = latestPlayEffectOf(state)?.condition?.status;
  return condition ? { ...state, table: withPlaysInProgress(state.table, [...plays.slice(0, -1), { ...play, condition }]) } : state;
}

function latestPlayEffectOf(state: { table: TableState; log: RecordEntry[] }): PendingPlayEffect | null {
  const { table } = state;
  if (table.segment !== 'playAndDraw') return null;
  const play = table.effect?.plays?.at(-1);
  if (!play) return null;
  const { target, card: name } = play;
  const model = name ? playModelOf(name) : undefined;
  if (!name || !model) return null;
  if (model.needsOpponentDilemmaPile && table.opponent !== 'bot') return null;
  // The Enterprise's "play at cost -4 to ignore its next ability" (#1811): the choice taken ignores the effect.
  // "You may play this personnel at cost +3 to download two cards" (#3089): only the choice taken has the effect.
  if (model.ignoredByCostChoice || model.onlyWithCostChoice) {
    const taken = entryCharges(state.log, target.entry).some(
      (ch) => ch.target.move === target.move && ch.target.card === target.card && ch.choiceTaken,
    );
    if (taken ? model.ignoredByCostChoice : model.onlyWithCostChoice) return null;
  }
  const stage = playStagesOf(model, orderChoicesOf(play.steps))[play.steps.length];
  if (!stage) return null;
  const instance = playedCardOnTable(table, name, play.to);
  if (!instance) return null;
  const missionIndex = table.missions.findIndex(
    (slot) =>
      slot.awayTeam.includes(instance) ||
      slot.ships.some((ship) => ship === instance || (ship.crew ?? []).includes(instance)) ||
      (slot.mission?.placedOn ?? []).includes(instance),
  );
  const ship = table.missions.flatMap((slot) => slot.ships).find((sh) => (sh.crew ?? []).includes(instance));
  const at: PlayedAt = { id: instance.id, ...(missionIndex >= 0 ? { missionIndex } : {}), ...(ship ? { shipId: ship.id } : {}) };
  // The counters left include the play's own cost, which its log entry already charged (#2874, Nanu Ari).
  const live = model.condition ? playConditionOf(model, { ...costFactsOf(table, []), countersLeft: countersLeftOf(state) }, at) : null;
  const condition = live && play.condition ? { ...live, status: play.condition } : live;
  return { target, id: instance.id, instance, name, model, condition, steps: play.steps, stage, at };
}

// The ships of the player as destinations of a download to a place (#1811), in slot order.
const downloadShipsOf = (table: TableState) =>
  table.missions.flatMap((slot, missionIndex) =>
    slot.ships.map((ship) => ({ id: ship.id, affiliation: String(inPlayRowOf(ship)?.affiliation ?? ''), missionIndex, instance: ship })),
  );

/** The ships a pending download to a place `to` may put its card aboard (#1811), the played card's mission first. */
export function downloadPlaceShipsOf(table: TableState, pending: PendingPlayEffect, to: DownloadTo): CardInstance[] {
  const missionIndex = table.missions.findIndex(
    (slot) =>
      slot.awayTeam.includes(pending.instance) ||
      slot.ships.some((ship) => ship === pending.instance || (ship.crew ?? []).includes(pending.instance)),
  );
  return downloadPlaceShips(to, downloadShipsOf(table), { id: pending.id, ...(missionIndex >= 0 ? { missionIndex } : {}) }).map(
    (s) => s.instance,
  );
}

// An order in progress (#1866): the `orderUsed` entry at `entry`, its card where it is now (on the table, or
// wherever its cost sent it), the order, its condition, the stages the record holds and the stage that comes next.
export interface PendingOrder {
  entry: number;
  id: string;
  instance: CardInstance;
  name: string;
  model: OrderModel;
  condition: PlayConditionState | null;
  steps: EffectStepRecord[];
  stage: EffectStage;
  /** The ship the card was aboard when its cost step `return` was paid (#2021), by instance id. */
  ship?: string;
}

// The ship a cost step `return` recorded (#2021), in a one-step record or any part of a list.
function costRecordAboard(record: unknown): string | undefined {
  const of = (r: unknown): string | undefined => {
    const aboard = r && typeof r === 'object' ? (r as OrderCostRecord).aboard : undefined;
    return typeof aboard === 'string' && aboard ? aboard : undefined;
  };
  const parts = record && typeof record === 'object' ? (record as OrderCostRecord).parts : undefined;
  return of(record) ?? (Array.isArray(parts) ? parts.map(of).find(Boolean) : undefined);
}

/**
 * The number of an order's cost record that bounds the cost of the events its destroy takes (#2555, #2558,
 * `EventsInPlayOf.costLessThan`, `costAtMost`): the count of a reveal, or the printed cost of the personnel a stop stopped
 * or a kill killed (#2646), or of the card a place placed (#3052), which a draw counts too (`recordedCost`); 0 with none.
 */
export function costRecordBound(record: unknown, bound: CostBound): number {
  return costRecordNumber(record, bound === 'revealed' ? 'revealedCount' : bound);
}

/** The printed cost of the card an order's random discard discarded (#2604, Improved Scenery); 0 with none. */
export const costRecordDiscardedCost = (record: unknown): number => costRecordNumber(record, 'discardedCost');

function costRecordNumber(record: unknown, field: 'revealedCount' | 'stoppedCost' | 'discardedCost' | 'killedCost' | 'placedCost'): number {
  const of = (r: unknown): number | undefined => {
    const n = r && typeof r === 'object' ? (r as OrderCostRecord)[field] : undefined;
    return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : undefined;
  };
  const parts = record && typeof record === 'object' ? (record as OrderCostRecord).parts : undefined;
  return of(record) ?? (Array.isArray(parts) ? parts.map(of).find((n) => n !== undefined) : undefined) ?? 0;
}

/**
 * The instance ids of the cards present with the ability's own card when a cost step `place` of the order's entry took
 * it to the top of the draw deck (#3052, Andro), in a one-step record or any part of a list; none with none.
 */
export function orderLeftPresent(entry: RecordEntry | undefined): string[] {
  const record: unknown = entry?.kind === 'orderUsed' ? entry.cost : undefined;
  const of = (r: unknown): string[] => {
    const ids = r && typeof r === 'object' ? (r as OrderCostRecord).leftPresent : undefined;
    return Array.isArray(ids) ? ids.filter((n): n is string => typeof n === 'string') : [];
  };
  const parts = record && typeof record === 'object' ? (record as OrderCostRecord).parts : undefined;
  return [...of(record), ...(Array.isArray(parts) ? parts.flatMap(of) : [])];
}

// The count of cards on the ability's own card a cost step `destroy` recorded (#2554), in a one-step record or any part
// of a list; 0 with none.
function costRecordOnThis(record: unknown): number {
  const of = (r: unknown): number => {
    const n = r && typeof r === 'object' ? (r as OrderCostRecord).onThis : undefined;
    return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0;
  };
  const parts = record && typeof record === 'object' ? (record as OrderCostRecord).parts : undefined;
  return of(record) || (Array.isArray(parts) ? (parts.map(of).find((n) => n > 0) ?? 0) : 0);
}

// The card titles of the cards of the hand a cost step `reveal` picked (#2665), in a one-step record or any part of a list.
function costRecordRevealedTitles(record: unknown): string[] {
  const of = (r: unknown): string[] => {
    const titles = r && typeof r === 'object' ? (r as OrderCostRecord).revealedTitles : undefined;
    return Array.isArray(titles) ? titles.filter((t): t is string => typeof t === 'string') : [];
  };
  const parts = record && typeof record === 'object' ? (record as OrderCostRecord).parts : undefined;
  return [...of(record), ...(Array.isArray(parts) ? parts.flatMap(of) : [])];
}

export const isOrderUsed = (entry: RecordEntry): entry is Extract<RecordEntry, { kind: 'orderUsed' }> =>
  entry.kind === 'orderUsed' &&
  typeof entry.id === 'string' &&
  typeof entry.card === 'string' &&
  isIndex(entry.order) &&
  isPlayEffectRecord(entry.effect);

// The options the `chooseOne` stages of an order's record picked (#2018), in order, for `orderStagesOf`.
// A combat's result (#2649) is a choice too: 1 for a win, which runs its "If you win" stages, 0 for a loss or a tie,
// 2 for a combat the opponent prevented (#2736), which runs neither.
export const orderChoicesOf = (steps: EffectStepRecord[]): number[] =>
  steps.flatMap((s) =>
    'skipped' in s
      ? []
      : s.step === 'option'
        ? [s.option]
        : s.step === 'combatResult'
          ? [s.result === 'won' ? 1 : s.result === 'prevented' ? 2 : 0]
          : [],
  );

// The order in progress (#1866), read from `table.effect.order` (#2220): its `orderUsed` entry of the current turn's
// orders segment, while its record lacks a stage. `orderUseState` sets the field, `withOrderSteps` advances it and
// clears it after the last stage, and the end of the segment clears it (`withEffectEnds`). Its card need not be on
// the table: a cost may have sent it to the bottom of the draw deck (Four of Nine). An entry that is not that order's
// is no order. Null otherwise.
export function pendingOrderOf(state: { table: TableState; log: RecordEntry[] }): PendingOrder | null {
  const { table, log } = state;
  const order = table.effect?.order;
  if (!order || table.segment !== 'orders') return null;
  const entry = log[order.entry];
  if (!entry || !isOrderUsed(entry) || entry.id !== order.id || entry.order !== order.order) return null;
  if (entry.turn !== table.turn || entrySegment(entry) !== 'orders') return null;
  const model = orderModelOf(order.card, order.order);
  if (!model) return null;
  const { steps } = order;
  const stage = orderStagesOf(model, orderChoicesOf(steps))[steps.length];
  const instance = stage ? findInstanceAnywhere(table, order.id)?.instance : undefined;
  if (!stage || !instance) return null;
  const live = playConditionOf(model, costFactsOf(table, []), { id: instance.id });
  const condition = live && entry.effect.condition ? { ...live, status: entry.effect.condition } : live;
  const ship = costRecordAboard(entry.cost);
  return { entry: order.entry, id: order.id, instance, name: order.card, model, condition, steps, stage, ...(ship ? { ship } : {}) };
}

/**
 * The `botDeck` row on `dilemmasDrawn` the bot may use to redraw its dilemmas now (#1563, #2113), with its use, or
 * null: the first row of its pile's trigger titles whose `limit` the uses in the log leave open. `botRedraws` takes
 * its `botPolicy`, and `gameReducer` refuses a `botAttempt` with `redrawn` when there is none.
 */
export function botRedrawUseOf(state: { table: TableState; log: RecordEntry[] }): { row: TriggerRow; use: BotDeckUse } | null {
  for (const row of botTriggerRowsFor(botPileTriggerTitles(state.table.botPile), 'dilemmasDrawn')) {
    const use = { title: row.title, row: botDeckRowsOf(row.title).indexOf(row) };
    if (abilityUsable(state.log, state.table.turn, { kind: 'botDeck', title: use.title, index: use.row }, row.limit)) return { row, use };
  }
  return null;
}

/**
 * The orders the table offers (#1866): in the orders segment, with no attempt in progress, nothing resolving and
 * no effect or order pending, each order of a card in its own place, less an order used this turn as often as its
 * `limit` allows (#1834), less one whose cost cannot be paid on this table (`costPayable`, #2020), and less the
 * orders of a stopped card (#2034): "You may use only unstopped personnel and ships to execute orders; a stopped card
 * cannot execute any further orders." (Rulebook v4, Turn Sequence › Execute Orders, p. 10). The use of an order checks
 * this list before its cost, so a card that its own cost stops ("stop this personnel") still pays it once; the reads
 * after the cost go through `orderCardsOf`, which keeps it.
 */
export function availableOrdersOf(state: { table: TableState; log: RecordEntry[] }): OrderCard[] {
  const { table, log } = state;
  if (table.segment !== 'orders' || table.attempt || table.resolving.length || pendingOrderOf(state) || pendingPlayEffectOf(state))
    return [];
  return orderCardsOf(table).filter(
    (o) =>
      !o.instance.stopped &&
      // A limit of every copy (#2402, "only one copy of this interrupt each turn") counts the uses of the card's title.
      abilityUsable(
        log,
        table.turn,
        { kind: 'order', id: o.instance.id, index: o.model.index, ...(o.model.limit?.allCopies ? { title: o.model.title } : {}) },
        o.model.limit,
      ) &&
      costPayable(table, o.model.cost, o.instance.id, { group: o.group }) &&
      // A place of the hand on the order's card (#2516, Watch Dog's "Place an interrupt from hand on this event") is the
      // whole of the order: with no card of the hand to place, it is not offered.
      o.model.steps.every((step) => step.kind !== 'place' || step.to.kind !== 'onThis' || handPlaceCandidates(table, step).length > 0) &&
      // An order that begins combat (#2649) is offered only while a group may begin it: at a mission that is not a
      // headquarters mission, with unstopped personnel that meet its text; an engagement (#2650) while a staffed ship may.
      // An engagement of the ship the order places (#2738) once the place runs (`mayBegin`).
      o.model.steps.every((step) => step.kind !== 'combat' || mayBegin(table, step, o.instance.id)) &&
      // A choice of combat or an engagement (#2652, All-Out War) while one of its options may begin.
      o.model.steps.every((step) => step.kind !== 'chooseOne' || step.options.some((opt) => chooseOnePayable(table, opt, o.instance.id))),
  );
}

// A trigger taken (#1904): the `triggerUsed` entry at `entry`, its offer's address, its row, its card's name and
// instance (null for the bot's deck, or a card no longer anywhere), the stages the log holds and the stage that
// comes next.
export interface PendingTrigger {
  entry: number;
  target: TriggerTarget;
  row: TriggerRow;
  name: string;
  instance: CardInstance | null;
  steps: EffectStepRecord[];
  stage: EffectStage;
}

/**
 * The stopped personnel an `unstop` stage of a trigger in progress may pick (#2197): those of the place its
 * `triggerUsed` entry recorded (`unstopScope`), still stopped, that pass the instruction's tests.
 */
export function triggerUnstopCandidatesOf(
  state: { table: TableState; log: RecordEntry[] },
  pending: Pick<PendingTrigger, 'entry'>,
  step: UnstopInstruction,
): CardInstance[] {
  const used = state.log[pending.entry];
  const scope = used?.kind === 'triggerUsed' && isNames(used.unstopScope) ? used.unstopScope : step.at || step.present ? [] : undefined;
  return scopedUnstopCandidates(state.table, step, scope);
}

/**
 * What a download of a trigger in progress takes (#2284): a `usedSkill` download only a card with one of the skills its
 * `triggerUsed` entry recorded (`eventSkills`), Kes Experienced Ocampa's "a personnel with that skill"; a
 * `notSpeciesOfPlayed` download (#2512) only a card of no species of the played card it recorded (`eventPlayed`), Noble
 * Intentions' "a personnel of a different species"; a `corresponds` download (#2537) only a card of the Commander
 * keyword's correspondence with the cards the player commands, stopped ones too ("When your card is stopped, you do not
 * "lose command" of that card", Glossary › stopped, p. 19), never the brig; a `costOfCardsOnThis` download of an order
 * in progress (#2554) only a card of the cost its `orderUsed` entry recorded; a `namedSkill` download of an order in
 * progress (#2698) only a card with the skill its card named; a `costAtMostCardsInHand` download (#2876) only a card of a
 * cost at most the cards of the hand; a `sameAffiliationAsSubject` download (#2866) only a card of an affiliation of the
 * personnel the use named (`eventSubjects`); any other as it is.
 */
export function eventDownloadOf<O extends Extract<DownloadOf, { kind: 'test' }>>(
  state: { log: RecordEntry[]; table: TableState },
  pending: (Pick<PendingTrigger, 'entry'> & { id?: string }) | null,
  of: O,
): O {
  // Third Neonatal Drone (#2876): a cost at most the cards of the hand when the stage runs, then any other reading.
  if (of.costAtMostCardsInHand)
    return eventDownloadOf(state, pending, { ...withCardsInHandCost(of, state.table.hand.length), costAtMostCardsInHand: undefined });
  // A Royal Welcome (#2698): the skill the order's card named, the card an order in progress names by `id`.
  if (of.namedSkill) {
    const id = pending && 'id' in pending ? pending.id : undefined;
    return withNamedSkill(of, id ? findInstanceAnywhere(state.table, id)?.instance.named : undefined);
  }
  if (of.sameAffiliationAsDiscarded) return withDiscardedAffiliation(of, resolveDiscardedOf(state));
  if (of.sameAffiliationAsSubject) {
    // Laavros Kreetassan Civil Servant (#2866): the personnel the use named, in the discard pile after a kill.
    const used = pending ? state.log[pending.entry] : undefined;
    const [id] = used?.kind === 'triggerUsed' && isNames(used.eventSubjects) ? used.eventSubjects : [];
    return withSubjectAffiliation(of, id ? findInstanceAnywhere(state.table, id)?.instance.card : null);
  }
  if (of.costOfCardsOnThis) {
    // Straight and Steady (#2554): the count its order's cost recorded.
    const used = pending ? state.log[pending.entry] : undefined;
    return withCardsOnThisCost(of, used?.kind === 'orderUsed' ? costRecordOnThis(used.cost) : 0);
  }
  if (of.copyOfRevealed) {
    // Broca Grovelling Lackey (#2665): the card titles its order's cost revealed.
    const used = pending ? state.log[pending.entry] : undefined;
    return withRevealedTitles(of, used?.kind === 'orderUsed' ? costRecordRevealedTitles(used.cost) : []);
  }
  if (of.corresponds)
    return withCorrespondence(
      of,
      commandedCardsOf(state.table, { stopped: true }).map((c) => c.card),
    );
  if (!of.usedSkill && !of.notSpeciesOfPlayed) return of;
  const used = pending ? state.log[pending.entry] : undefined;
  const skilled = withUsedSkills(of, used?.kind === 'triggerUsed' && isNames(used.eventSkills) ? used.eventSkills : undefined);
  return withPlayedSpecies(skilled, eventPlayedCardOf(state.table, used));
}

/**
 * The unchosen dilemmas of the `dilemmasChosen` event a trigger in progress was taken on (#2177), the ids its
 * `triggerUsed` entry recorded, each still on the dilemma pile, in the pile's order. A place of them (#2317) keeps only
 * those of its types. A card moved off the pile since is none of them. The selector `unchosenDilemmas` of the verb
 * examine (#2307, `shownCardsOf`), for an examine and a place alike.
 */
export function unchosenCandidatesOf(
  state: { table: TableState; log: RecordEntry[] },
  pending: Pick<PendingTrigger, 'entry' | 'stage'>,
): CardInstance[] {
  const lead = pending.stage.lead;
  const cards = shownCardsOf(state.table, { kind: 'unchosenDilemmas' }, { used: state.log[pending.entry] });
  const of = lead.kind === 'place' ? lead.of : undefined;
  return of?.kind === 'unchosenDilemmas' ? cards.filter((c) => unchosenTypeTakes(of, c.card)) : cards;
}

/**
 * The dilemmas an exchange stage may take beneath the attempted mission (#2187, #2302): of its filter, for Telle Macet's
 * Aide those that no attempt faced this turn (`underUnfacedOf`), only the dual ones (`beneathMissionCandidatesOf`).
 */
export function faceExchangeCandidatesOf(
  state: { table: TableState; log: RecordEntry[] },
  pending: Pick<PendingTrigger, 'stage'>,
): CardInstance[] {
  const lead = pending.stage.lead;
  return lead.kind === 'exchange' ? beneathMissionCandidatesOf(state.table, state.log, lead) : [];
}

export const isTriggerUsed = (entry: RecordEntry): entry is Extract<RecordEntry, { kind: 'triggerUsed' }> =>
  entry.kind === 'triggerUsed' && isTriggerTarget(entry.target) && typeof entry.card === 'string' && isPlayEffectRecord(entry.effect);

/** The instructions of a trigger row the player runs: a `botDeck` row's bot-only instruction (#1906) is never one. */
export const triggerPlayerSteps = (row: TriggerRow): Instruction[] =>
  row.steps.filter((s): s is Instruction => s.kind !== 'botRedrawDilemmas' && s.kind !== 'selectAgain' && s.kind !== 'replacePick');

/**
 * The stages of a trigger row's player instructions, with the options its `chooseOne` stages picked in `steps` (#2567,
 * Tampering With Time), as an order's (`orderStagesOf`).
 */
export const triggerStagesOf = (row: TriggerRow, steps: EffectStepRecord[] = []): EffectStage[] =>
  stagesOf(triggerPlayerSteps(row), orderChoicesOf(steps));

/**
 * The trigger in progress (#1904), read from `table.effect.trigger` (#2220): its `triggerUsed` entry of the current
 * turn, while its record lacks a stage of its row. `triggerUseState` sets the field, `withTriggerSteps` advances it
 * and clears it after the last stage, and the end of the turn clears it (`withEffectEnds`). Its card need not be on
 * the table: a use cost may have destroyed it, and "this personnel is killed" left it in the discard pile. An entry
 * that is not that trigger's is no trigger. Null otherwise.
 */
export function pendingTriggerOf(state: { table: TableState; log: RecordEntry[] }): PendingTrigger | null {
  const { table, log } = state;
  const trigger = table.effect?.trigger;
  if (!trigger) return null;
  const entry = log[trigger.entry];
  if (
    !entry ||
    !isTriggerUsed(entry) ||
    entry.turn !== table.turn ||
    entry.card !== trigger.card ||
    !sameTriggerTarget(entry.target, trigger.target)
  )
    return null;
  const row = triggerRowsOf(trigger.card)[trigger.target.row];
  if (!row) return null;
  const { steps } = trigger;
  const stage = triggerStagesOf(row, steps)[steps.length];
  if (!stage) return null;
  const instance = trigger.target.source === 'botDeck' ? null : (findInstanceAnywhere(table, trigger.target.source)?.instance ?? null);
  return { entry: trigger.entry, target: trigger.target, row, name: trigger.card, instance, steps, stage };
}
