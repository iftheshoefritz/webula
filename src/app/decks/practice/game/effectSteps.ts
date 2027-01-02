// The steps of an effect in progress (#2219): the next stage, Skip and Done, and the spends of counters a
// mission allows. Each step amends the entry that started the effect, so one undo takes it back.

import { TableState } from '../tableReducer';
import { playStagesOf } from '../../../../lib/playModels';
import { orderStagesOf } from '../../../../lib/orderModels';
import { resolveModelOf, resolveStagesOf } from '../../../../lib/resolveModels';
import { removesItselfFromGame } from '../../../../lib/playCost';
import { discardFromHandOf, handHasNoneFor, stagesOf } from '../../../../lib/effectSteps';
import { sameTriggerTarget } from '../triggers';
import { playPasses, type PlayTest } from '../../../../lib/tableView';
import { missionModelsWith, type MissionSpendModel } from '../../../../lib/missionModels';
import { cardSpendOf } from '../../../../lib/cardSpends';
import { commandsMissionTitled, slotsTitled, spendCandidatesOf, spendChoiceStep, type SpendCandidate } from '../missionSpends';
import {
  type EffectStepRecord,
  type RecordEntry,
  type RecordPlace,
  type PlayEffectStepRecord,
  entrySegment,
  isIndex,
  isPlayEffectRecord,
  isTriggerTarget,
  moveCosts,
  moveEffects,
  sameTarget,
} from './record/entries';
import { cardName, missionName, moveEntry } from './record/entryFor';
import { abilityUsable, effectiveRecord } from './record/facts';
import type { EffectStepInput, GameState } from './state';
import {
  type PendingOrder,
  type PendingPlayEffect,
  type PendingTrigger,
  countersLeftOf,
  effectSubjectOf,
  isOrderUsed,
  isTriggerUsed,
  orderChoicesOf,
  pendingOrderOf,
  pendingPlayEffectOf,
  pendingTriggerOf,
  triggerStagesOf,
} from './pending';
import { finishDriven, finishResolving, resolvingExitOf, resolvingRecalled } from './resolve';
import { recordStepName, runStage } from './runStage';
import { resolvingDriverOf, withOrderInProgress, withPlaySteps, withResolvingSteps, withTriggerInProgress } from './effectInProgress';
import { combatInProgressOf } from './combat';

// The next stage of the effect being resolved (#1863). A resolving event's stage is one `effectStep` entry, and
// after its last stage the event goes to the discard pile (a recalled one, #1764, or one whose text removes it, #2530,
// removed from the game). A
// "when you play" stage amends the play's entry (`withPlayEffectSteps`); a play aboard the played ship (#1811)
// adds its charged move to the play's entry, or after a correction of the charge is one move entry of its own
// whose `effectOf` holds the stage.
export function effectStepState(state: GameState, input: EffectStepInput): GameState {
  const subject = effectSubjectOf(state);
  if (!subject) return state;
  const ran = runStage(state, subject, input);
  if (!ran) return state;
  if (subject.kind === 'resolving') {
    // A choice (#2530, Tacking Into the Wind) is last only when the picked option adds no stage after it.
    const picked = orderChoicesOf([ran.record]);
    const model = resolveModelOf(subject.name);
    const last = picked.length && model ? !resolveStagesOf(model, [...subject.choices, ...picked])[subject.stage.index + 1] : subject.last;
    // A recalled event (#1764), or one whose text removes it (#2530, Tacking Into the Wind's "Remove this event from
    // the game."), ends removed from the game, as Resolved → Remove from game (#1730) leaves it.
    const removed = last && (resolvingRecalled(state) || removesItselfFromGame(subject.event.card));
    // The stage goes on the card's own record (#2594); the finish takes the card out, and the record with it.
    const table = last ? finishResolving(ran.table, subject.event.id, removed) : withResolvingSteps(ran.table, [ran.record]);
    // An event that shuffled itself into the deck (#3072, Waken Superior Sleeper) has left the zone already.
    const left = !ran.table.resolving.some((c) => c.id === subject.event.id);
    if (last && !left && table === ran.table) return state;
    const entry: RecordEntry = {
      kind: 'effectStep',
      event: subject.name,
      step: ran.record,
      ...(last ? { ended: true as const } : {}),
      ...(removed ? { removed: true as const } : {}),
      turn: table.turn,
      segment: table.segment,
    };
    return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
  }
  if (subject.kind === 'order') return withOrderSteps(state, subject.pending, [ran.record], ran.table);
  if (subject.kind === 'trigger') return withTriggerSteps(state, subject.pending, [ran.record], ran.table);
  const { pending } = subject;
  if (!ran.played) return withPlayEffectSteps(state, pending, [ran.record], ran.table);
  const moves = moveEntry(state.table, [ran.played], false);
  const last = state.log[state.log.length - 1];
  // The play's own entry gains the move of the second play.
  if (pending.target.entry === state.log.length - 1 && last?.kind === 'move') {
    const amended = withPlayEffectSteps(state, pending, [ran.record], ran.table);
    const entry = amended.log[amended.log.length - 1];
    if (entry?.kind !== 'move') return state;
    return { ...amended, log: [...amended.log.slice(0, -1), { ...entry, moves: [...entry.moves, ...moves] }] };
  }
  // After a correction of the charge, one move entry of the second play holds the stage too.
  const condition = pending.steps.length === 0 && pending.condition ? { condition: pending.condition.status } : {};
  const entry: RecordEntry = {
    kind: 'move',
    moves,
    effectOf: { target: { ...pending.target }, card: pending.name, effect: { ...condition, steps: [ran.record] } },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  const table = withPlaySteps(ran.table, pending.target, [ran.record], condition.condition);
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

/**
 * An offer of a mission's spend of counters (#1754, #2098): the slot of the mission, its name, its `spend` row, the
 * entries of this turn's plays that enabled it (for the charge chip; none for another condition), and, when an instruction
 * needs the player's choice, the cards it may pick. A card placed on a ship (#3284, `cardSpends.ts`) offers its spend
 * too: `placed` is that card and its ship, and `slot` and `mission` those of the ship's mission.
 */
export interface SpendOffer {
  slot: number;
  mission: string;
  spend: SpendOfferModel;
  entries: number[];
  candidates?: SpendCandidate[];
  placed?: { id: string; card: string; ship: string; shipId: string };
}

/** The spend of an offer: a mission's row, or a placed card's, whose condition is that it is placed on a ship. */
export type SpendOfferModel = Omit<MissionSpendModel, 'condition'> & {
  condition: MissionSpendModel['condition'] | { kind: 'placedOnShip' };
};

/** Whether the offer `offer` is the one an action names: a placed card by its id, a mission by its slot. */
export const isSpendOfferFor = (offer: SpendOffer, action: { slot: number; card?: string }): boolean =>
  action.card !== undefined ? offer.placed?.id === action.card : !offer.placed && offer.slot === action.slot;

// The entries of this turn's plays of a card that passes `play` into the away team of the mission `mission` or onto
// its mission card, never into a crew there, in the effective log `log`, so a cancelled play enables nothing.
function playsHereThisTurn(table: TableState, log: RecordEntry[], mission: string, play: PlayTest): number[] {
  const here = (to: RecordPlace): boolean =>
    (to.kind === 'awayTeam' && to.mission === mission) || (to.kind === 'on' && to.card === mission);
  return log.flatMap((e, i) =>
    e.turn === table.turn &&
    entrySegment(e) === 'playAndDraw' &&
    e.kind === 'move' &&
    e.moves.some((m) => {
      const costs = moveCosts(m);
      return here(m.to) && !!costs && costs.some((c, j) => typeof c === 'number' && playPasses(m.plays?.[j], play));
    })
      ? [i]
      : [],
  );
}

/**
 * The spends of counters the missions allow now (#1754, #2098), one offer for each row of the mission registry with a
 * `spend` ability, at the first slot whose mission has its title. Only in play and draw, while its condition holds,
 * its `limit` allows another use (#1834), and its instructions can do something: a draw needs a card in the draw deck, a
 * download a card that passes its test.
 */
export function missionSpendOffersOf(table: TableState, log: RecordEntry[]): SpendOffer[] {
  if (table.segment !== 'playAndDraw') return [];
  const effective = effectiveRecord(log);
  const missionOffers = missionModelsWith('spend').flatMap(({ model, ability: { spend } }) => {
    const slot = slotsTitled(table, model.title)[0];
    if (slot === undefined) return [];
    const mission = missionName(table, slot);
    if (!abilityUsable(effective, table.turn, { kind: 'missionSpend', mission }, spend.limit)) return [];
    const condition = spend.condition;
    const entries = condition.kind === 'playedHereThisTurn' ? playsHereThisTurn(table, effective, mission, condition.play) : [];
    if (condition.kind === 'playedHereThisTurn' ? !entries.length : commandsMissionTitled(table, condition.title)) return [];
    if (spend.steps.some((s) => s.kind === 'draw') && table.drawDeck.length === 0) return [];
    const choice = spendChoiceStep(spend.steps);
    const candidates = choice ? spendCandidatesOf(table, choice) : undefined;
    if (candidates && !candidates.length) return [];
    return [{ slot, mission, spend, entries, ...(candidates ? { candidates } : {}) }];
  });
  return [...missionOffers, ...placedSpendOffersOf(table, log)];
}

// The spends of the cards placed on the player's ships (#3284, Chaotic Space's "You may spend four counters to remove
// this card from the game."): one offer for each copy, while the turn has the counters left. Rulebook v4, 1. Play and
// Draw Cards (p. 8): "so long as you do not spend more than seven counters per turn."
function placedSpendOffersOf(table: TableState, log: RecordEntry[]): SpendOffer[] {
  const rows = table.missions.flatMap((m, slot) =>
    m.ships.flatMap((ship) =>
      (ship.placedOn ?? []).flatMap((c) => {
        const row = cardSpendOf(c.card?.originalName ?? c.card?.name);
        return row?.source === 'placedOnShip' ? [{ slot, ship, card: c, row }] : [];
      }),
    ),
  );
  if (!rows.length) return [];
  const left = countersLeftOf({ table, log });
  return rows.flatMap(({ slot, ship, card, row }): SpendOffer[] =>
    row.counters > left
      ? []
      : [
          {
            slot,
            mission: missionName(table, slot),
            spend: { counters: row.counters, condition: { kind: 'placedOnShip' }, steps: row.steps },
            entries: [],
            placed: { id: card.id, card: cardName(table, card.id), ship: cardName(table, ship.id), shipId: ship.id },
          },
        ],
  );
}

// A mission's spend (#1754, #2098), or a placed card's (#3284, `placed` on its entry), checked again against `missionSpendOffersOf`, so a stale dispatch changes
// nothing: the stages of its `spend` row, each run by `runStage` with the action as its input. One entry, the table
// before it its undo.
export function missionSpendState(state: GameState, action: { slot: number; card?: string; ids?: string[]; order?: string[] }): GameState {
  const offer = missionSpendOffersOf(state.table, state.log).find((o) => isSpendOfferFor(o, action));
  if (!offer) return state;
  let table = state.table;
  const steps: EffectStepRecord[] = [];
  for (const stage of stagesOf(offer.spend.steps)) {
    const ran = runStage(
      { ...state, table },
      { kind: 'spend', slot: offer.slot, ...(offer.placed ? { id: offer.placed.id } : {}), stage },
      { ids: action.ids, order: action.order },
    );
    if (!ran) return state;
    table = ran.table;
    steps.push(ran.record);
  }
  if (table === state.table) return state;
  const entry: RecordEntry = {
    kind: 'missionSpend',
    mission: offer.mission,
    cost: offer.spend.counters,
    steps,
    ...(offer.placed ? { placed: { card: offer.placed.card, ship: offer.placed.ship } } : {}),
    turn: table.turn,
    segment: table.segment,
  };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// Adds `steps` to the record of the pending effect (#1800), with the table they left. While the play's entry is
// the last of the log, the steps amend its move and the undo snapshot stays the table from before the play, so
// one undo takes back the play and every step. After a correction of a charge the steps go into one
// `playEffect` entry of their own, which later steps amend, and whose undo takes back the effect only.
// The play on the table advances by the same steps (#2220).
function withPlayEffectSteps(state: GameState, pending: PendingPlayEffect, steps: PlayEffectStepRecord[], stepped: TableState): GameState {
  const last = state.log.length - 1;
  const condition = pending.steps.length === 0 && pending.condition ? { condition: pending.condition.status } : {};
  const table = withPlaySteps(stepped, pending.target, steps, condition.condition);
  const entry = state.log[last];
  const { target } = pending;
  if (target.entry === last && entry?.kind === 'move' && isIndex(target.move) && isIndex(target.card)) {
    const moves = entry.moves.map((move, m) => {
      if (m !== target.move) return move;
      const effects = moveEffects(move);
      const own = effects[target.card!];
      effects[target.card!] = { ...(own?.condition ? { condition: own.condition } : condition), steps: [...(own?.steps ?? []), ...steps] };
      return { ...move, effects };
    });
    return { table, log: [...state.log.slice(0, -1), { ...entry, moves }], undo: state.undo, redo: [] };
  }
  if (entry?.kind === 'playEffect' && entry.target && sameTarget(entry.target, target) && isPlayEffectRecord(entry.effect)) {
    const amended: RecordEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  const added: RecordEntry = {
    kind: 'playEffect',
    target: { ...target },
    card: pending.name,
    effect: { ...condition, steps },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, added], undo: [...state.undo, state.table], redo: [] };
}

// Skip and Done of the pending effect (#1800): every stage left is recorded as skipped, so the panel does not
// open again on a reload. The table does not change. A first stage that is no "may" (#1808, a discard from hand)
// is not skipped while the hand holds a card it may take; with none (`handHasNoneFor`), Done records that it discarded no
// card.
export function effectSkipState(state: GameState): GameState {
  // A resolving event has no Skip; an interrupt its order or trigger drives (#2595) skips that effect's stages.
  const driver = resolvingDriverOf(state.table);
  if (state.table.resolving.length && !driver) return state;
  // An order (#1866): every stage left is recorded as skipped. The player chose to use it, so no stage holds it.
  const order = !driver || driver.kind === 'order' ? pendingOrderOf(state) : null;
  if (order) {
    const left = orderStagesOf(order.model, orderChoicesOf(order.steps)).slice(order.steps.length);
    return withOrderSteps(
      state,
      order,
      left.map((s): EffectStepRecord => ({ step: recordStepName(s.lead), skipped: true })),
      state.table,
    );
  }
  // A taken trigger (#1904): as a "when you play" effect, a first stage that is no "may" (Li Nalas's discard) is not
  // skipped while the hand holds a card; with an empty hand Done records that it discarded no card.
  const trigger = !driver || driver.kind === 'trigger' ? pendingTriggerOf(state) : null;
  if (trigger) {
    const handEmpty = handHasNoneFor(trigger.stage.lead, state.table.hand);
    if (trigger.steps.length === 0 && !trigger.stage.may && !handEmpty) return state;
    const left = triggerStagesOf(trigger.row, trigger.steps).slice(trigger.steps.length);
    const steps = left.map((s, i): EffectStepRecord =>
      i === 0 && !s.may && discardFromHandOf(s.lead) && handEmpty && trigger.steps.length === 0
        ? { step: 'discard', cards: [] }
        : { step: recordStepName(s.lead), skipped: true },
    );
    return withTriggerSteps(state, trigger, steps, state.table);
  }
  if (driver) return state;
  const pending = pendingPlayEffectOf(state);
  if (!pending) return state;
  const handEmpty = handHasNoneFor(pending.stage.lead, state.table.hand);
  if (pending.steps.length === 0 && !pending.stage.may && !handEmpty) return state;
  const left = playStagesOf(pending.model, orderChoicesOf(pending.steps)).slice(pending.steps.length);
  const steps = left.map((s, i): EffectStepRecord =>
    i === 0 && !s.may && discardFromHandOf(s.lead) && handEmpty && pending.steps.length === 0
      ? { step: 'discard', cards: [] }
      : { step: recordStepName(s.lead), skipped: true },
  );
  return withPlayEffectSteps(state, pending, steps, state.table);
}

// The record names of the stages of a combat (#2649).
const COMBAT_RECORDS: readonly string[] = ['combat', 'combatResult', 'combatEnd'];

// Adds `steps` to the record of the order in progress (#1866), with the table they left. While its entry is the
// last of the log, the steps amend it and the undo snapshot stays the table from before the use, so one undo takes
// back the cost and every step. Otherwise they go into one `orderEffect` entry, which later steps amend.
// The order in progress on the table advances by the same steps (#2220), and ends after its last stage, when the
// interrupt it played leaves the resolving zone (#2595): to the discard pile, or removed from the game.
function withOrderSteps(state: GameState, pending: PendingOrder, steps: EffectStepRecord[], stepped: TableState): GameState {
  const recorded = [...pending.steps, ...steps];
  const more = !!orderStagesOf(pending.model, orderChoicesOf(recorded))[recorded.length];
  const current = stepped.effect?.order;
  const progressed = withOrderInProgress(stepped, more && current ? { ...current, steps: recorded } : undefined);
  const table = more
    ? progressed
    : finishDriven(progressed, (d) => d.kind === 'order' && d.entry === pending.entry, resolvingExitOf(pending.model));
  const last = state.log.length - 1;
  const entry = state.log[last];
  // A combat (#2649) is long: each of its stages, and each stage while it is in progress, is an entry of its own, so
  // each has its undo.
  const ownEntry = steps.some((r) => COMBAT_RECORDS.includes(r.step)) || combatInProgressOf(pending.steps) !== null;
  if (!ownEntry && pending.entry === last && entry && isOrderUsed(entry)) {
    const amended: RecordEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  if (!ownEntry && entry?.kind === 'orderEffect' && entry.target === pending.entry && isPlayEffectRecord(entry.effect)) {
    const amended: RecordEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  const added: RecordEntry = {
    kind: 'orderEffect',
    target: pending.entry,
    card: pending.name,
    effect: { steps },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, added], undo: [...state.undo, state.table], redo: [] };
}

// Adds `steps` to the record of the trigger in progress (#1904), with the table they left. While its entry is the last
// of the log, the steps amend it and the undo snapshot stays the table from before the take, so one undo takes back
// the cost and every step. Otherwise they go into one `triggerEffect` entry, which later steps amend.
// The trigger in progress on the table advances by the same steps (#2220), and ends after its last stage, when the
// interrupt it played leaves the resolving zone (#2595): to the discard pile, or removed from the game.
export function withTriggerSteps(state: GameState, pending: PendingTrigger, steps: EffectStepRecord[], stepped: TableState): GameState {
  const recorded = [...pending.steps, ...steps];
  const more = !!triggerStagesOf(pending.row, recorded)[recorded.length];
  const progressed = withTriggerInProgress(
    stepped,
    more ? { entry: pending.entry, target: { ...pending.target }, card: pending.name, steps: recorded } : undefined,
  );
  const table = more
    ? progressed
    : finishDriven(progressed, (d) => d.kind === 'trigger' && sameTriggerTarget(d.target, pending.target), !!pending.row.removeFromGame);
  const last = state.log.length - 1;
  const entry = state.log[last];
  if (pending.entry === last && entry && isTriggerUsed(entry)) {
    const amended: RecordEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  if (
    entry?.kind === 'triggerEffect' &&
    isTriggerTarget(entry.target) &&
    sameTriggerTarget(entry.target, pending.target) &&
    isPlayEffectRecord(entry.effect)
  ) {
    const amended: RecordEntry = { ...entry, effect: { ...entry.effect, steps: [...entry.effect.steps, ...steps] } };
    return { table, log: [...state.log.slice(0, -1), amended], undo: state.undo, redo: [] };
  }
  const added: RecordEntry = {
    kind: 'triggerEffect',
    target: { ...pending.target },
    card: pending.name,
    effect: { steps },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, added], undo: [...state.undo, state.table], redo: [] };
}
