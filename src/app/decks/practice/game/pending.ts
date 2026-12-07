// The effect in progress (#2219): the pending "when you play" effect, order and trigger, and the stage the
// player must act on. `gameReducer` gates the turn on them. Each reader finds its effect in the record.

import { cardDisplayName } from '../../../../lib/cardCount';
import { CardInstance, findInstanceAnywhere, TableState } from '../tableReducer';
import { resolveModelOf, resolveStagesOf } from '../../../../lib/resolveModels';
import { PlayConditionState, PlayModel, playConditionOf, playModelOf, playStagesOf } from '../../../../lib/playModels';
import { OrderModel, orderModelOf, orderStagesOf } from '../../../../lib/orderModels';
import { inPlayRowOf } from '../keptAffiliation';
import { costPayable, orderCardsOf, OrderCard } from '../orders';
import { downloadPlaceShips, DownloadTo, EffectStage, EffectStep, stagesOf, unchosenTypeTakes } from '../../../../lib/effectSteps';
import { botDeckRowsOf, botTriggerRowsFor, triggerRowsOf, type TriggerRow } from '../../../../lib/triggers';
import { botPileTriggerTitles } from '../../../../lib/dilemmaBot/botPiles';
import { sameTriggerTarget } from '../triggers';
import { costFactsOf } from '../costFacts';
import { type BotDeckUse, type ChargeTarget, type EffectStepRecord, type RecordEntry, type RecordPlace, type OrderCostRecord, type PlayEffectRecord, type PlayEffectStepRecord, type TriggerTarget, entrySegment, isIndex, isPlayEffectRecord, isTriggerTarget, moveCosts, moveEffects, sameTarget } from './record/entries';
import { cardName, missionName } from './record/entryFor';
import { abilityUsable, effectiveRecord, entryCharges } from './record/facts';

// The stage of the resolving event's resolve model (#1739, #1863), derived from the log so an undo and a reload
// agree: the number of stage records of this event after the latest move of a card into the resolving zone, a
// `resolveDrew` of before #1863 counting as the first of These Are The Voyages' two. Null when nothing resolves,
// the event has no model, or every stage is done.
export function resolveStageOf(state: { table: TableState; log: RecordEntry[] }): EffectStage | null {
  const event = state.table.resolving;
  if (!event) return null;
  const name = cardName(state.table, event.id);
  const model = resolveModelOf(name);
  if (!model) return null;
  let done = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'effectStep' || entry.kind === 'resolveDrew') {
      if (entry.event !== name || (entry.kind === 'effectStep' && entry.ended)) break;
      done++;
      continue;
    }
    if (
      entry.kind === 'resolveBottom' ||
      entry.kind === 'resolveDiscardDraw' ||
      entry.kind === 'resolveDownloaded' ||
      entry.kind === 'resolveExchanged' ||
      entry.kind === 'playCancelled'
    )
      break;
    if (entry.kind === 'move' && entry.moves.some((m) => m.to.kind === 'resolving')) break;
  }
  return resolveStagesOf(model)[done] ?? null;
}

// The effect a stage applies to (#1863): the resolving event when one resolves, as the page shows it, otherwise
// a pending ability of a card, and its current stage. The pending abilities are tried in turn
// (`PENDING_ABILITIES`): the order in progress (#1866, the orders segment), then the "when you play" effect (play
// and draw). A new kind of ability, such as a trigger, joins that list with its own `pending` reader.
export type EffectSubject =
  | { kind: 'resolving'; event: CardInstance; name: string; stage: EffectStage; last: boolean }
  | { kind: 'play'; pending: PendingPlayEffect; stage: EffectStage }
  | { kind: 'order'; pending: PendingOrder; stage: EffectStage }
  | { kind: 'trigger'; pending: PendingTrigger; stage: EffectStage };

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
  const event = state.table.resolving;
  if (event) {
    const stage = resolveStageOf(state);
    const model = resolveModelOf(cardName(state.table, event.id));
    if (!stage || !model) return null;
    return { kind: 'resolving', event, name: cardName(state.table, event.id), stage, last: stage.index === resolveStagesOf(model).length - 1 };
  }
  for (const read of PENDING_ABILITIES) {
    const subject = read(state);
    if (subject) return subject;
  }
  return null;
}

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
}

// The steps the log holds for the play at `target` (#1800): its move's record, then each `playEffect` entry
// that names it, in order; the condition of the first that has one.
function playEffectRecordOf(log: RecordEntry[], target: ChargeTarget): PlayEffectRecord {
  const entry = log[target.entry];
  const move = entry?.kind === 'move' && isIndex(target.move) ? entry.moves[target.move] : undefined;
  const own = move && isIndex(target.card) ? moveEffects(move)[target.card] : null;
  const later = log
    .slice(target.entry + 1)
    .flatMap((e) =>
      e.kind === 'playEffect' && !!e.target && sameTarget(e.target, target) && isPlayEffectRecord(e.effect)
        ? [e.effect]
        : e.kind === 'move' && e.effectOf?.target && sameTarget(e.effectOf.target, target) && isPlayEffectRecord(e.effectOf.effect)
          ? [e.effectOf.effect]
          : []
    );
  const records = [...(own ? [own] : []), ...later];
  const condition = records.find((r) => r.condition !== undefined)?.condition;
  return { ...(condition ? { condition } : {}), steps: records.flatMap((r) => r.steps) };
}

// The played card on the table (#1800): in an away team, a crew or a ship row, or placed on a mission card (#1789), by
// its name, the one at the place the play logged first.
export function playedCardOnTable(table: TableState, name: string, to: RecordPlace): CardInstance | null {
  const found: { instance: CardInstance; here: boolean }[] = [];
  table.missions.forEach((slot, i) => {
    const mission = missionName(table, i);
    const named = (c: CardInstance) => !!c.card && cardDisplayName(c.card) === name;
    const missionCard = slot.mission?.card ? cardDisplayName(slot.mission.card) : '';
    (slot.mission?.placedOn ?? []).filter(named).forEach((instance) => found.push({ instance, here: to.kind === 'on' && to.card === missionCard }));
    slot.awayTeam.filter(named).forEach((instance) => found.push({ instance, here: to.kind === 'awayTeam' && to.mission === mission }));
    slot.ships.forEach((ship) => {
      if (named(ship)) found.push({ instance: ship, here: to.kind === 'shipRow' && to.mission === mission });
      const shipName = ship.card ? cardDisplayName(ship.card) : '';
      (ship.crew ?? []).filter(named).forEach((instance) => found.push({ instance, here: to.kind === 'crew' && to.ship === shipName }));
    });
  });
  return (found.find((f) => f.here) ?? found[0])?.instance ?? null;
}

// The pending "when you play" effect (#1800), derived from the effective log so an undo, a redo and a reload
// agree: the latest play of the current turn's play and draw, when its card has a model, its record does not
// hold every step yet, and the card still stands in an away team, a crew or a ship row, or on a mission card. A later play, the end
// of the segment, the card leaving the table and a Cancel of the play (`effectiveRecord`) end it. Null otherwise.
export function pendingPlayEffectOf(state: { table: TableState; log: RecordEntry[] }): PendingPlayEffect | null {
  const { table } = state;
  if (table.segment !== 'playAndDraw') return null;
  const log = effectiveRecord(state.log);
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.turn !== table.turn) return null;
    if (entrySegment(entry) !== 'playAndDraw') return null;
    if (entry.kind !== 'move') continue;
    for (let m = entry.moves.length - 1; m >= 0; m--) {
      const move = entry.moves[m];
      const costs = moveCosts(move);
      if (!costs) continue;
      for (let c = costs.length - 1; c >= 0; c--) {
        if (costs[c] === null) continue;
        const name = move.cards[c];
        const model = name ? playModelOf(name) : undefined;
        if (!name || !model) return null;
        const target = { entry: i, move: m, card: c };
        // The Enterprise's "play at cost -4 to ignore its next ability" (#1811): the choice taken ignores the effect.
        if (
          model.ignoredByCostChoice &&
          entryCharges(state.log, i).some((ch) => ch.target.move === m && ch.target.card === c && ch.choiceTaken)
        )
          return null;
        const record = playEffectRecordOf(log, target);
        const stage = playStagesOf(model)[record.steps.length];
        if (!stage) return null;
        const instance = playedCardOnTable(table, name, move.to);
        if (!instance) return null;
        const missionIndex = table.missions.findIndex(
          (slot) =>
            slot.awayTeam.includes(instance) ||
            slot.ships.some((ship) => ship === instance || (ship.crew ?? []).includes(instance)) ||
            (slot.mission?.placedOn ?? []).includes(instance)
        );
        const live = playConditionOf(model, costFactsOf(table, []), { id: instance.id, ...(missionIndex >= 0 ? { missionIndex } : {}) });
        const condition = live && record.condition ? { ...live, status: record.condition } : live;
        return { target, id: instance.id, instance, name, model, condition, steps: record.steps, stage };
      }
    }
  }
  return null;
}

// The ships of the player as destinations of a download to a place (#1811), in slot order.
const downloadShipsOf = (table: TableState) =>
  table.missions.flatMap((slot, missionIndex) =>
    slot.ships.map((ship) => ({ id: ship.id, affiliation: String(inPlayRowOf(ship)?.affiliation ?? ''), missionIndex, instance: ship }))
  );

/** The ships a pending download to a place `to` may put its card aboard (#1811), the played card's mission first. */
export function downloadPlaceShipsOf(table: TableState, pending: PendingPlayEffect, to: DownloadTo): CardInstance[] {
  const missionIndex = table.missions.findIndex(
    (slot) => slot.awayTeam.includes(pending.instance) || slot.ships.some((ship) => ship === pending.instance || (ship.crew ?? []).includes(pending.instance))
  );
  return downloadPlaceShips(to, downloadShipsOf(table), { id: pending.id, ...(missionIndex >= 0 ? { missionIndex } : {}) }).map((s) => s.instance);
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
  /** The ship the card was aboard when its `returnThisToHand` cost was paid (#2021), by instance id. */
  ship?: string;
}

// The ship a `returnThisToHand` cost recorded (#2021), in a one-part record or any part of a list.
function costRecordAboard(record: unknown): string | undefined {
  const of = (r: unknown): string | undefined => {
    const aboard = r && typeof r === 'object' ? (r as OrderCostRecord).aboard : undefined;
    return typeof aboard === 'string' && aboard ? aboard : undefined;
  };
  const parts = record && typeof record === 'object' ? (record as OrderCostRecord).parts : undefined;
  return of(record) ?? (Array.isArray(parts) ? parts.map(of).find(Boolean) : undefined);
}

export const isOrderUsed = (entry: RecordEntry): entry is Extract<RecordEntry, { kind: 'orderUsed' }> =>
  entry.kind === 'orderUsed' && typeof entry.id === 'string' && typeof entry.card === 'string' && isIndex(entry.order) && isPlayEffectRecord(entry.effect);

// The stages the log holds for the order at `entry`: its own record, then each `orderEffect` entry that names it.
function orderRecordOf(log: RecordEntry[], entry: number): EffectStepRecord[] {
  const own = log[entry];
  if (!own || !isOrderUsed(own)) return [];
  const later = log
    .slice(entry + 1)
    .flatMap((e) => (e.kind === 'orderEffect' && e.target === entry && isPlayEffectRecord(e.effect) ? e.effect.steps : []));
  return [...own.effect.steps, ...later];
}

// The options the `chooseOne` stages of an order's record picked (#2018), in order, for `orderStagesOf`.
export const orderChoicesOf = (steps: EffectStepRecord[]): number[] =>
  steps.flatMap((s) => (s.step === 'option' && !('skipped' in s) ? [s.option] : []));

// The order in progress (#1866), derived from the log so an undo, a redo and a reload agree: the latest
// `orderUsed` of the current turn's orders segment, while its record lacks a stage. Its card need not be on the
// table: a cost may have sent it to the bottom of the draw deck (Four of Nine). The end of the segment ends it, and
// an unknown or malformed entry is no order. Null otherwise.
export function pendingOrderOf(state: { table: TableState; log: RecordEntry[] }): PendingOrder | null {
  const { table, log } = state;
  if (table.segment !== 'orders') return null;
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.turn !== table.turn || entrySegment(entry) !== 'orders') return null;
    if (entry.kind !== 'orderUsed') continue;
    if (!isOrderUsed(entry)) return null;
    const model = orderModelOf(entry.card, entry.order);
    if (!model) return null;
    const steps = orderRecordOf(log, i);
    const stage = orderStagesOf(model, orderChoicesOf(steps))[steps.length];
    const instance = stage ? findInstanceAnywhere(table, entry.id)?.instance : undefined;
    if (!stage || !instance) return null;
    const live = playConditionOf(model, costFactsOf(table, []), { id: instance.id });
    const condition = live && entry.effect.condition ? { ...live, status: entry.effect.condition } : live;
    const ship = costRecordAboard(entry.cost);
    return { entry: i, id: entry.id, instance, name: entry.card, model, condition, steps, stage, ...(ship ? { ship } : {}) };
  }
  return null;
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
  if (table.segment !== 'orders' || table.attempt || table.resolving || pendingOrderOf(state) || pendingPlayEffectOf(state)) return [];
  return orderCardsOf(table).filter(
    (o) =>
      !o.instance.stopped &&
      abilityUsable(log, table.turn, { kind: 'order', id: o.instance.id, index: o.model.index }, o.model.limit) &&
      costPayable(table, o.model.cost, o.instance.id),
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
 * The unchosen dilemmas of the `dilemmasChosen` event a trigger in progress was taken on (#2177), the ids its
 * `triggerUsed` entry recorded, each still on the dilemma pile, in the pile's order. An `unchosenOnThis` stage keeps
 * only those of its types. A card moved off the pile since is none of them.
 */
export function unchosenCandidatesOf(state: { table: TableState; log: RecordEntry[] }, pending: Pick<PendingTrigger, 'entry' | 'stage'>): CardInstance[] {
  const used = state.log[pending.entry];
  const ids = used?.kind === 'triggerUsed' && Array.isArray(used.eventUnchosen) ? used.eventUnchosen : [];
  const lead = pending.stage.lead;
  return state.table.dilemmaPile.filter((c) => ids.includes(c.id) && (lead.kind !== 'unchosenOnThis' || unchosenTypeTakes(lead, c.card)));
}

export const isTriggerUsed = (entry: RecordEntry): entry is Extract<RecordEntry, { kind: 'triggerUsed' }> =>
  entry.kind === 'triggerUsed' && isTriggerTarget(entry.target) && typeof entry.card === 'string' && isPlayEffectRecord(entry.effect);

// The stages the log holds for the trigger taken at `entry`: its own record, then each `triggerEffect` entry that names
// its offer.
function triggerRecordOf(log: RecordEntry[], entry: number): EffectStepRecord[] {
  const own = log[entry];
  if (!own || !isTriggerUsed(own)) return [];
  const later = log
    .slice(entry + 1)
    .flatMap((e) => (e.kind === 'triggerEffect' && isTriggerTarget(e.target) && sameTriggerTarget(e.target, own.target) && isPlayEffectRecord(e.effect) ? e.effect.steps : []));
  return [...own.effect.steps, ...later];
}

/** The steps of a trigger row the player runs: a `botDeck` row's bot-only step (#1906) is never one. */
export const triggerPlayerSteps = (row: TriggerRow): EffectStep[] =>
  row.steps.filter((s): s is EffectStep => s.kind !== 'botRedrawDilemmas' && s.kind !== 'selectAgain' && s.kind !== 'replacePick');

/**
 * The trigger in progress (#1904), derived from the log so an undo, a redo and a reload agree: the latest
 * `triggerUsed` of the current turn while its record lacks a stage of its row. Its card need not be on the table: a
 * use cost may have destroyed it, and "this personnel is killed" left it in the discard pile. Null otherwise.
 */
export function pendingTriggerOf(state: { table: TableState; log: RecordEntry[] }): PendingTrigger | null {
  const { table, log } = state;
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.turn !== table.turn) return null;
    if (entry.kind !== 'triggerUsed') continue;
    if (!isTriggerUsed(entry)) return null;
    const row = triggerRowsOf(entry.card)[entry.target.row];
    if (!row) return null;
    const steps = triggerRecordOf(log, i);
    const stage = stagesOf(triggerPlayerSteps(row))[steps.length];
    if (!stage) return null;
    const instance = entry.target.source === 'botDeck' ? null : (findInstanceAnywhere(table, entry.target.source)?.instance ?? null);
    return { entry: i, target: entry.target, row, name: entry.card, instance, steps, stage };
  }
  return null;
}
