// The costs and the charges (#2219): a correction of a charge, a change of the turn's limit, the choices of a
// play's cost (personnel, a download, a use of a card, a discard), a Dismiss, and the cost of an order or an
// ability (`costPaid`, over the cost steps of `src/lib/costSteps.ts`).

import { unhandledKind } from '../../../../lib/unhandledKind';
import { cannotBeStoppedOn, CardInstance, findInstanceAnywhere, TableState, tableReducer } from '../tableReducer';
import { costPlayOf } from '../../../../lib/playCost';
import { rowCardTitleOf } from '../../../../lib/cardTitle';
import {
  costOptionsOf,
  costPickCount,
  stepIsRandom,
  stepNeedsPick,
  type Cost,
  type CostPlaceTo,
  type CostStep,
} from '../../../../lib/costSteps';
import { costCandidates, losesASkill, missionSlotTitled, shipAboardOf, skillLevelOnTableOf } from '../orders';
import { allSkillsLoss } from '../../../../lib/modifiers';
import { setUntil } from './stop';
import { killMoves } from './toDiscardPile';
import { moveCards } from './move';
import { downloadTakes } from '../../../../lib/effectSteps';
import { choiceDiscardTop, isCountedChoice, isDownloadChoice, isPersonnelChoice } from '../../../../lib/costModels/model';
import { chosenPersonnel, personnelChoiceDelta } from '../personnelChoice';
import type { CostUse } from '../../../../lib/costModels/model';
import { cappedLimit } from '../../../../lib/costModels/registry';
import { type ChargeTarget, type RecordEntry, type OrderCostRecord, isIndex, sameTarget } from './record/entries';
import { cardName } from './record/entryFor';
import {
  type RecordCharge,
  abilityUsable,
  effectiveRecord,
  entryCharges,
  pendingDiscountsOf,
  tableLimits,
  turnChoiceTaken,
  turnCounterLimit,
  uncappedTurnCounterLimit,
} from './record/facts';
import type { GameState } from './state';
import { playedCardOnTable } from './pending';

// The counters the uses taken on `charge` took off (#1713).
const usedAmount = (charge: RecordCharge): number => (charge.uses ?? []).reduce((sum, u) => (u.used ? sum + u.amount : sum), 0);

// The entry of a correction of a charge, or null when the action names no charge or changes nothing.
// A cost below 0 is 0.
// A counted choice's correction (#1695) names its count, and makes an entry when only the count changes.
export function chargeCorrectionEntry(
  state: GameState,
  action: { target: ChargeTarget; cost: number; source?: string; count?: number; named?: string },
): RecordEntry | null {
  const charge = entryCharges(state.log, action.target.entry).find((c) => sameTarget(c.target, action.target));
  if (!charge) return null;
  // A choice of the played card's model sets the cost it offered less the uses already taken on the play
  // (#1713), so a use and the choice sum in either order. A plain Free, minus or plus sets what it says.
  const used = action.source && action.source === charge.source?.title ? usedAmount(charge) : 0;
  const to = Math.max(0, Math.round(action.cost) - used);
  if (!Number.isFinite(to)) return null;
  const choice = charge.source?.choice;
  const counted =
    action.source &&
    action.source === charge.source?.title &&
    isCountedChoice(choice) &&
    isIndex(action.count) &&
    action.count <= choice.max
      ? { count: action.count, counted: choice.label }
      : null;
  // A choice not taken yet makes its entry even when the uses already took the cost to where it leads (#1713).
  const takesChoice =
    !!action.source && action.source === charge.source?.title && !!choice && !isCountedChoice(choice) && !charge.choiceTaken;
  // A choice that names a dilemma (#1761) takes a title, and makes no entry without one.
  const nameDilemma = takesChoice && !!choice && 'nameDilemma' in choice && choice.nameDilemma === true;
  const named = nameDilemma && typeof action.named === 'string' ? action.named.trim() : '';
  if (nameDilemma && !named) return null;
  if (to === charge.cost && !takesChoice && (!counted || counted.count === (charge.choiceCount ?? 0))) return null;
  return {
    kind: 'chargeCorrected',
    target: charge.target,
    ...(charge.draw ? { draw: true as const } : { card: charge.card }),
    from: charge.cost,
    to,
    ...(action.source ? { source: action.source } : {}),
    ...(counted ?? {}),
    ...(named ? { named } : {}),
    turn: state.table.turn,
    segment: state.table.segment,
  };
}

// The table with `named` and the turn kept on the card the play at `target` played (#2141), as it stands now. Unchanged
// when the card is no longer in an away team, a crew, a ship row or on a mission card.
export function withChargeNamed(state: GameState, target: ChargeTarget, named: string): TableState {
  const entry = effectiveRecord(state.log)[target.entry];
  const move = entry?.kind === 'move' && target.move !== undefined ? entry.moves[target.move] : undefined;
  const name = move && target.card !== undefined ? move.cards[target.card] : null;
  const instance = move && name ? playedCardOnTable(state.table, name, move.to) : null;
  return instance ? tableReducer(state.table, { type: 'setNamed', id: instance.id, named, namedTurn: state.table.turn }) : state.table;
}

// The entry of a change of the current turn's limit, or null at 0 going down. A change by a model's
// choice names its source and the charge that offered it (#1655), or no charge for a choice of the turn
// (#1704), which a model makes once a turn. Under a cap (#1704) a raise still counts, against the uncapped
// limit, and a lowering lowers the limit shown.
export function counterLimitEntry(state: GameState, action: { delta: number; source?: string; target?: ChargeTarget }): RecordEntry | null {
  const { turn } = state.table;
  if (action.source && !action.target && turnChoiceTaken(state.log, turn, action.source)) return null;
  const { grants, caps } = tableLimits(state.table);
  const uncapped = uncappedTurnCounterLimit(state.log, turn, grants);
  const shown = cappedLimit(uncapped, caps);
  const delta = Math.round(action.delta);
  const from = delta < 0 ? shown : uncapped;
  const next = Math.max(0, from + delta);
  if (!Number.isFinite(next) || next === from) return null;
  return {
    kind: 'counterLimit',
    delta: next - uncapped,
    limit: cappedLimit(next, caps),
    ...(action.source ? { source: action.source } : {}),
    ...(action.source && action.target ? { target: action.target } : {}),
    turn,
    segment: state.table.segment,
  };
}

// A choice of personnel (#1712): the play's charge must offer it, under `source`, and not have taken it.
// The ids are filtered to the unstopped personnel the player commands as the table stands, so a stale,
// stopped or brig id is dropped. The chosen are stopped, and the limit rises by their different
// affiliations, in one `counterLimit` entry whose undo snapshot is the table before the stops. Nobody
// chosen changes nothing.
export function choosePersonnelState(state: GameState, action: { ids: string[]; source: string; target: ChargeTarget }): GameState {
  const charge = entryCharges(state.log, action.target.entry).find((c) => sameTarget(c.target, action.target));
  if (!charge || charge.choiceTaken || charge.source?.title !== action.source || !isPersonnelChoice(charge.source.choice)) {
    return state;
  }
  const chosen = chosenPersonnel(state.table, action.ids);
  if (!chosen.length) return state;
  const affiliations = personnelChoiceDelta(chosen);
  // One personnel or more give one affiliation or more, so the limit always moves; should it not, the
  // entry still records the stops, with a delta of 0.
  const { turn, segment } = state.table;
  const { grants, caps } = tableLimits(state.table);
  const limit = counterLimitEntry(state, { delta: affiliations, source: action.source, target: charge.target }) ?? {
    kind: 'counterLimit' as const,
    delta: 0,
    limit: turnCounterLimit(state.log, turn, grants, caps),
    source: action.source,
    target: charge.target,
    turn,
    segment,
  };
  const entry = { ...limit, stopped: chosen.map((c) => c.name), affiliations } as RecordEntry;
  const table = tableReducer(state.table, { type: 'setStopped', ids: chosen.map((c) => c.id), stopped: true });
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// A download of the play's charge (#1762, K'mtar): the charge must offer a download choice, under `source`,
// not taken. The ids must be 1 to the choice's most different cards of its type in the draw deck. They go to
// the hand, the draw deck shuffles in the carried `order` (a missing or stale one leaves it as it is), and
// one `eventsDownloaded` entry records them by id, for the discount each leaves (`pendingDiscountsOf`).
export function downloadForChargeState(
  state: GameState,
  action: { ids: string[]; source: string; target: ChargeTarget; order?: string[] },
): GameState {
  const charge = entryCharges(state.log, action.target.entry).find((c) => sameTarget(c.target, action.target));
  const choice = charge?.source?.choice;
  if (!charge || charge.choiceTaken || charge.source?.title !== action.source || !isDownloadChoice(choice)) return state;
  const ids = [...new Set(action.ids)];
  if (ids.length !== action.ids.length || ids.length < 1 || ids.length > choice.max) return state;
  const cards = ids.map((id) => state.table.drawDeck.find((c) => c.id === id));
  if (!cards.every((c) => c?.card?.type === choice.download)) return state;
  let table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'hand' }), state.table);
  table = tableReducer(table, { type: 'shuffle', location: 'drawDeck', order: action.order ?? table.drawDeck.map((c) => c.id) });
  const entry: RecordEntry = {
    kind: 'eventsDownloaded',
    target: charge.target,
    source: action.source,
    cards: ids.map((id) => ({ id, name: cardName(state.table, id) })),
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// Whether the card of `use` still stands where its effect needs it (#1713): in the core for a destroy, and
// for a stop unstopped in an away team or a crew, never the brig. With the `log`, a use with a `limit` (#1834)
// that its card already took that many times this turn is not available either.
export function costUseAvailable(table: TableState, use: Pick<CostUse, 'id' | 'effect' | 'title' | 'limit'>, log?: RecordEntry[]): boolean {
  if (log && !abilityUsable(log, table.turn, { kind: 'tableUse', id: use.id, title: use.title }, use.limit)) return false;
  if (use.effect === 'destroy') return table.core.some((c) => c.id === use.id);
  if (use.effect === 'revealTop') return table.core.some((c) => c.id === use.id) && table.drawDeck.length > 0;
  return table.missions.some((slot) =>
    [...slot.awayTeam, ...slot.ships.flatMap((ship) => ship.crew ?? [])].some(
      (c) => c.id === use.id && c.card?.type === 'personnel' && !c.stopped,
    ),
  );
}

// A use of a card on the table (#1713): the play's charge must offer it, not have taken it, and its card
// must still stand where the effect needs it. The card is destroyed (moved to the discard pile) or
// stopped, and the charge goes down by the use's amount, never below 0, in one `chargeCorrected` entry
// whose undo snapshot is the table before the effect.
export function cardUseState(state: GameState, action: { target: ChargeTarget; id: string }): GameState {
  const charge = entryCharges(state.log, action.target.entry).find((c) => sameTarget(c.target, action.target));
  const use = charge?.uses?.find((u) => u.id === action.id);
  if (!charge || !use || use.used || !costUseAvailable(state.table, use, state.log)) return state;
  if (use.effect === 'revealTop') {
    // The New Resistance (#1763): the top card of the draw deck is revealed, and no card moves; the entry
    // records it and whether it is a Dissident personnel, which lets it play from the draw deck at −3.
    const top = state.table.drawDeck[0];
    const play = costPlayOf(top.card, top.id);
    const entry: RecordEntry = {
      kind: 'chargeCorrected',
      target: charge.target,
      card: charge.card,
      from: charge.cost,
      to: charge.cost,
      source: use.title,
      used: { id: use.id, name: cardName(state.table, use.id), effect: use.effect },
      revealed: {
        id: top.id,
        name: cardName(state.table, top.id),
        dissident: play.type === 'personnel' && (play.keywords ?? []).includes('dissident'),
      },
      turn: state.table.turn,
      segment: state.table.segment,
    };
    return { table: state.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
  }
  const table = tableReducer(
    state.table,
    use.effect === 'destroy' ? { type: 'move', id: use.id, to: 'discard' } : { type: 'setStopped', ids: [use.id], stopped: true },
  );
  if (table === state.table) return state;
  const entry: RecordEntry = {
    kind: 'chargeCorrected',
    target: charge.target,
    card: charge.card,
    from: charge.cost,
    to: Math.max(0, charge.cost - use.amount),
    source: use.title,
    used: { id: use.id, name: cardName(state.table, use.id), effect: use.effect },
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// A `discardTop` choice (#1744): the play's charge must offer it, under `source`, and not have taken it, and
// the draw deck must hold as many cards as it discards. The top cards go to the discard pile, top first, and
// the cost becomes the choice's, in one `chargeCorrected` entry that names them, whose undo snapshot is the
// table before the discard.
export function discardForChargeState(state: GameState, action: { target: ChargeTarget; source: string }): GameState {
  const charge = entryCharges(state.log, action.target.entry).find((c) => sameTarget(c.target, action.target));
  const choice = charge?.source?.choice;
  const n = choiceDiscardTop(choice);
  if (!charge || charge.choiceTaken || charge.source?.title !== action.source || !n || choice?.cost === undefined) return state;
  const top = state.table.drawDeck.slice(0, n);
  if (top.length < n) return state;
  const correction = chargeCorrectionEntry(state, { target: action.target, cost: choice.cost, source: action.source });
  if (!correction) return state;
  const table = top.reduce((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'discard' }), state.table);
  const entry = { ...correction, discarded: top.map((c) => cardName(state.table, c.id)) } as RecordEntry;
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// The entry of a dismiss of a pending discount (#1656), or null when no pending discount of the
// current turn came from the play at `target`.
export function discountDismissedEntry(state: GameState, action: { target: ChargeTarget }): RecordEntry | null {
  const discount = pendingDiscountsOf(state.log, state.table.turn).find((d) => sameTarget(d.origin, action.target));
  if (!discount) return null;
  return {
    kind: 'discountDismissed',
    target: { ...discount.origin },
    source: discount.title,
    turn: state.table.turn,
    segment: state.table.segment,
  };
}

// A card names a card again (#1789), from its badge in a card list panel: a `cardNamed` entry of its own, whose undo
// takes back the name only. The first name is the `nameCard` instruction of the card's play (#2114), recorded in the play's
// effect. Nothing writes `RecordMove.named` any more; an old save's still reads.
export function setNamedState(state: GameState, action: { id: string; named?: string }): GameState {
  const table = tableReducer(state.table, { type: 'setNamed', id: action.id, ...(action.named ? { named: action.named } : {}) });
  if (table === state.table || !action.named) return table === state.table ? state : { ...state, table, redo: [] };
  const found = findInstanceAnywhere(table, action.id);
  if (!found) return state;
  const name = cardName(table, action.id);
  const on = typeof found.zone === 'object' && found.zone.zone === 'on' ? cardName(table, found.zone.targetId) : undefined;
  const entry: RecordEntry = {
    kind: 'cardNamed',
    card: name,
    named: action.named,
    ...(on ? { on } : {}),
    turn: state.table.turn,
    segment: state.table.segment,
  };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// What one cost step did (#2296): the step, the names of the cards it took, as the table stood before it, the option
// of a step with options (#2016), the ship a returned card was aboard (#2021), and the points it lost. A caller folds
// these into its own record.
export interface CostStepPaid {
  step: CostStep;
  names: string[];
  option?: string;
  aboard?: string;
  lostPoints?: number;
  /** The count of the cards of the revealed hand that pass the reveal's test (#2555), and the name of one. */
  revealedCount?: number;
  revealedOf?: string;
  /** The card titles of the cards of the hand a `fromHand` reveal revealed (#2665), "a copy of that event". */
  revealedTitles?: string[];
  /** The count of cards on the ability's own card before its destroy (#2554); absent with none. */
  onThis?: number;
  /** The printed cost of the personnel a stop with `recordCost` stopped (#2558). */
  stoppedCost?: number;
  /** The printed cost of the card a random discard from the hand discarded (#2604, Improved Scenery). */
  discardedCost?: number;
  /** The printed cost of the personnel a kill with `recordCost` killed (#2646). */
  killedCost?: number;
  /** The printed cost of the card a place of a card present with `recordCost` placed (#3052). */
  placedCost?: number;
  /** The ids of the cards of its away team or crew a place of the card itself on top of the deck took it from (#3052). */
  leftPresent?: string[];
}

// What a payment reads beyond the steps (#2341): the candidates of a random step on a table, which only a trigger's
// cost has, and whether a lost point is paid at a score of 0, losing 0, as a trigger's always was.
export interface CostPayment {
  randomOf?: (table: TableState, step: CostStep) => string[];
  loseAtZero?: true;
  /**
   * The personnel an attempt ability's use changes (#2399), for a pick relative to it (`HandPick.notSpeciesOfTarget`), or
   * the personnel a trigger's prevent is for (#2621), for a stop present with him (`presentWithSubject`).
   */
  targetId?: string;
}

// The payment of the cost steps `steps` of the ability of the card `sourceId`, named `sourceName` (#1957, #2296). The
// steps are paid in their order (#2012), each on the table the steps before it left, its candidates read there with
// `groupOf` of that table, the source's group. Each step that takes a pick takes the next of `picks`, one per such
// step, or `ids` for a cost with one; a random step takes the one id the page rolled (`withShuffleOrders`), which must
// be one of `payment.randomOf`. A payment with a wrong pick, a step that cannot be paid, or a step that changes nothing
// is refused whole (null), so the state stays unchanged: "You cannot play these cards unless you pay all of their
// costs" (Play and Draw Cards › Paying Costs, p. 8). `action.option` is the option of a step with options (#2016). The
// new table and what each step did.
export function costStepsPaid(
  start: TableState,
  steps: Cost,
  sourceId: string,
  sourceName: string,
  groupOf: (table: TableState) => CardInstance[] | undefined,
  action: { ids?: string[]; picks?: string[][]; option?: number },
  payment: CostPayment = {},
): { table: TableState; paid: CostStepPaid[] } | null {
  const takesIds = (step: CostStep) => stepNeedsPick(step) || stepIsRandom(step);
  const pickCount = steps.filter(takesIds).length;
  const picks: unknown[] = Array.isArray(action.picks) ? action.picks : action.ids !== undefined ? [action.ids] : [];
  if (pickCount > 0 && picks.length !== pickCount) return null;
  let table = start;
  let next = 0;
  const paid: CostStepPaid[] = [];
  for (const step of steps) {
    const pick = takesIds(step) ? picks[next++] : undefined;
    const one = costStepPaid(
      table,
      step,
      sourceId,
      sourceName,
      groupOf(table),
      Array.isArray(pick) ? pick : undefined,
      action.option,
      payment,
    );
    if (!one) return null;
    table = one.table;
    paid.push(one.paid);
  }
  return { table, paid };
}

// The record of one paid step, in the shape `costPaid` wrote before the steps (#2296), so an old save reads the same.
function orderCostRecordOf(paid: CostStepPaid): OrderCostRecord {
  const { step, names } = paid;
  if (step.kind === 'discard') {
    return step.of.kind === 'drawDeckTop'
      ? { discardedTop: names }
      : {
          discarded: names,
          ...(paid.option !== undefined ? { option: paid.option } : {}),
          ...(paid.discardedCost !== undefined ? { discardedCost: paid.discardedCost } : {}),
        };
  }
  // A removal, of the card itself too (#3070, Omnipotent Armament), is no destroy.
  if (step.kind === 'remove') return { removed: names };
  if (step.kind === 'destroy') return { destroyed: names, ...(paid.onThis ? { onThis: paid.onThis } : {}) };
  if (step.kind === 'kill' && step.of.kind === 'captive') return { killed: names };
  // The player's own personnel (#2618), whose kill is a `killed` event, as a trigger's cost records it.
  if (step.kind === 'kill' && (step.of.kind === 'yourPersonnelAboard' || step.of.kind === 'yourPersonnel'))
    return {
      killedPersonnel: names,
      ...(paid.aboard ? { aboard: paid.aboard } : {}),
      ...(paid.killedCost !== undefined ? { killedCost: paid.killedCost } : {}),
    };
  // The kill of the card itself (#2841, Lyndsay Ballard Back From the Dead) is a `killed` event as another's is.
  if (step.kind === 'kill') return { killedPersonnel: names };
  if (step.kind === 'stop')
    return {
      stopped: names,
      ...(paid.aboard ? { aboard: paid.aboard } : {}),
      ...(paid.stoppedCost !== undefined ? { stoppedCost: paid.stoppedCost } : {}),
    };
  if (step.kind === 'place')
    return step.to.kind === 'onThis'
      ? { placedOnThis: names }
      : step.to.kind === 'drawDeckTop'
        ? { placedOnTop: names, ...(paid.leftPresent ? { leftPresent: paid.leftPresent } : {}) }
        : { placed: names, ...(paid.placedCost !== undefined ? { placedCost: paid.placedCost } : {}) };
  if (step.kind === 'return') return { returned: names, ...(paid.aboard ? { aboard: paid.aboard } : {}) };
  // The cards of the hand a reveal picked (#2665), by name, and by card title for a copy of one.
  if (step.kind === 'reveal' && step.of.kind === 'fromHand') return { revealed: names, revealedTitles: paid.revealedTitles ?? [] };
  if (step.kind === 'reveal')
    return paid.revealedCount !== undefined
      ? { revealedCount: paid.revealedCount, ...(paid.revealedOf ? { revealedOf: paid.revealedOf } : {}) }
      : {};
  // The personnel a cost chose (#3018) are named by the effect that takes them.
  if (step.kind === 'choose') return {};
  // Chang Gorkon's Chief of Staff (#2984): "lost 2 Treachery".
  // Forra Gegen Unorthodox Theorist (#3273): "lost all skills except Honor".
  if (step.kind === 'lose' && 'allSkills' in step) return { lostAllSkills: [...(step.except ?? [])] };
  if (step.kind === 'lose') return { lostSkill: { skill: step.skill, level: step.level } };
  if (step.kind === 'score') return { lostPoints: paid.lostPoints ?? 0 };
  unhandledKind(step);
  return { lostPoints: paid.lostPoints ?? 0 };
}

// The payment of the cost `cost` of an order or an attempt ability (#1957): `costStepsPaid`, its steps folded into the
// log's record, a one-step cost's record flat and a list's with the record of each step under `parts` (#2012), and no
// record for no cost.
export function costPaid(
  start: TableState,
  cost: Cost,
  sourceId: string,
  sourceName: string,
  groupOf: (table: TableState) => CardInstance[] | undefined,
  action: { ids?: string[]; picks?: string[][]; option?: number },
  payment: CostPayment = {},
): { table: TableState; record?: OrderCostRecord } | null {
  const done = costStepsPaid(start, cost, sourceId, sourceName, groupOf, action, payment);
  if (!done) return null;
  const records = done.paid.map(orderCostRecordOf);
  const record = records.length > 1 ? { parts: records } : records[0];
  return { table: done.table, ...(record ? { record } : {}) };
}

// The table with the cards `ids` placed where a cost step `to` names: on the source, on the bottom of the draw deck
// one after another, the last at the very bottom (#2022), or on its top (#2620), the last on the very top. A card placed
// on an event from the discard pile or the hand is not in play: the `move` sets its `notInPlay` (#1943). Or in the
// discard pile (#2865, Doctor Chaotica). Beneath the
// player's mission of a card title (#2868, Ferengi Computer), the first slot of that title; with none, nothing moves,
// so the payment is refused.
const placedTo = (table: TableState, ids: string[], to: CostPlaceTo, sourceId: string): TableState => {
  if (to.kind === 'beneathMission') {
    const slot = missionSlotTitled(table, to.title);
    return slot < 0 ? table : (moveCards(table, ids, { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } }) ?? table);
  }
  return ids.reduce<TableState>(
    (t, id) =>
      tableReducer(
        t,
        to.kind === 'onThis'
          ? { type: 'move', id, to: { zone: 'on', targetId: sourceId } }
          : to.kind === 'discardPile'
            ? { type: 'move', id, to: 'discard' }
            : { type: 'move', id, to: 'drawDeck', position: to.kind === 'drawDeckTop' ? 'top' : 'bottom' },
      ),
    table,
  );
};

// The sum of the printed costs of the cards `ids` on `start` (#2558, #2646), as the table stood before the step.
const printedCostOf = (start: TableState, ids: string[]): number =>
  ids.reduce((sum, id) => sum + (Number(findInstanceAnywhere(start, id)?.instance.card?.cost) || 0), 0);

// The unstopped personnel of the away team or crew that holds `id` (#2982), other than that card.
function unstoppedPresentWith(table: TableState, id: string): string[] {
  const groups = table.missions.flatMap((m) => [m.awayTeam, ...m.ships.map((s) => s.crew ?? [])]);
  const group = groups.find((g) => g.some((c) => c.id === id)) ?? [];
  return group.filter((c) => c.id !== id && c.card?.type === 'personnel' && !c.stopped).map((c) => c.id);
}

// The payment of one cost step on `start`: the pick `ids` must be `costPickCount` distinct cards of the step's
// candidates, or it is refused (null), and a payment that changes nothing is refused too. A step with options (#2016)
// needs `option`, an index of its options: the pick is then the count of that option, all of its candidates, so a
// pick that mixes the options, or has the other option's count, is refused.
function costStepPaid(
  start: TableState,
  step: CostStep,
  sourceId: string,
  sourceName: string,
  group: CardInstance[] | undefined,
  pick: string[] | undefined,
  option: number | undefined,
  payment: CostPayment,
): { table: TableState; paid: CostStepPaid } | null {
  const changed = (table: TableState, paid: Omit<CostStepPaid, 'step'>) => (table === start ? null : { table, paid: { step, ...paid } });
  if (stepIsRandom(step)) {
    // The card the page rolled (#2083, #2196); the reducer rolls nothing.
    const id = Array.isArray(pick) && pick.length === 1 ? pick[0] : undefined;
    if (typeof id !== 'string' || !(payment.randomOf?.(start, step) ?? []).includes(id)) return null;
    const names = [cardName(start, id)];
    if (step.kind === 'discard') {
      // Improved Scenery (#2604): the printed cost of the discarded card, for "equal to the cost of the discarded card".
      const discardedCost = Number(findInstanceAnywhere(start, id)?.instance.card?.cost) || 0;
      return changed(tableReducer(start, { type: 'move', id, to: 'discard' }), { names, discardedCost });
    }
    // Bridge Officer's Test (#2397): the verb kill's moves, to the discard pile.
    if (step.kind === 'kill') return changed(killMoves([id]).reduce(tableReducer, start), { names });
    return changed(tableReducer(start, { type: 'move', id, to: 'drawDeck', position: 'bottom' }), { names });
  }
  if (stepNeedsPick(step)) {
    const options = costOptionsOf(step);
    const chosen = options.length ? (isIndex(option) ? options[option] : undefined) : undefined;
    if (options.length && !chosen) return null;
    if (chosen?.drawDeckTop) {
      // "the top two cards of your deck" (#2504): the whole count from the top, or not at all; the pick is empty, and
      // the moves are a `drawDeckTop` discard's.
      if (pick?.length) return null;
      const top = start.drawDeck.slice(0, chosen.count);
      if (chosen.count < 1 || top.length < chosen.count) return null;
      const table = top.reduce<TableState>((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'discard' }), start);
      return changed(table, { names: top.map((c) => cardName(start, c.id)), option: chosen.text });
    }
    const ids = Array.isArray(pick) ? [...new Set(pick)] : [];
    const allowed = new Set(costCandidates(start, step, sourceId, group, option, payment.targetId).map((c) => c.id));
    const count = costPickCount(step, option);
    if (count < 1 || ids.length !== count || ids.length !== (pick?.length ?? 0) || !ids.every((id) => allowed.has(id))) return null;
    const names = ids.map((id) => cardName(start, id));
    if (step.kind === 'discard') {
      const table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), start);
      return changed(table, { names, ...(chosen ? { option: chosen.text } : {}) });
    }
    if (step.kind === 'stop') {
      // Preeminent Precision (#2557): the ship the stopped personnel is aboard, for "that ship".
      const ship = step.of.kind === 'yourPersonnel' && step.of.aboardShip ? shipAboardOf(start, ids[0]) : undefined;
      // Moment of Triumph (#2558): the printed cost of the personnel stopped, for the destroy's bound.
      const stoppedCost = step.of.kind === 'yourPersonnel' && step.of.recordCost ? printedCostOf(start, ids) : undefined;
      return changed(tableReducer(start, { type: 'setStopped', ids, stopped: true }), {
        names,
        ...(ship ? { aboard: ship.id } : {}),
        ...(stoppedCost !== undefined ? { stoppedCost } : {}),
      });
    }
    // Face Off (#2557): "Kill your captive": the personnel of the brig to the discard pile, the verb kill's moves.
    // Vorta Discipline (#2646): the printed cost of the personnel killed, for the destroy's bound.
    // The Killers Are Here (#2737): the ship the killed personnel was aboard, for "that ship".
    if (step.kind === 'kill') {
      const killedCost = step.of.kind === 'yourPersonnel' && step.of.recordCost ? printedCostOf(start, ids) : undefined;
      const ship = step.of.kind === 'yourPersonnelAboard' ? shipAboardOf(start, ids[0]) : undefined;
      return changed(killMoves(ids).reduce(tableReducer, start), {
        names,
        ...(ship ? { aboard: ship.id } : {}),
        ...(killedCost !== undefined ? { killedCost } : {}),
      });
    }
    if (step.kind === 'place') {
      // Seven of Nine Part of the Greater Whole (#3052): the printed cost of the card placed, for "that Drone's cost".
      const placedCost = step.of.kind === 'present' && step.of.recordCost ? printedCostOf(start, ids) : undefined;
      return changed(placedTo(start, ids, step.to, sourceId), { names, ...(placedCost !== undefined ? { placedCost } : {}) });
    }
    // Umat'Adan Eager Fifth (#2975): the picked personnel to the hand.
    if (step.kind === 'return') return changed(tableReducer(start, { type: 'move', id: ids[0], to: 'hand' }), { names });
    // Discreet Inquiry (#2665): the picked cards stay in the hand; only the record changes (Glossary › reveal, p. 19).
    if (step.kind === 'reveal') {
      const revealedTitles = ids.map((id) => rowCardTitleOf(findInstanceAnywhere(start, id)?.instance.card ?? {}));
      return { table: start, paid: { step, names, revealedTitles } };
    }
    // Reyga Young Scientist (#3024): the picked cards from beneath the mission to the discard pile, set apart there.
    if (step.kind === 'remove' && step.of.kind === 'beneathMission') {
      const moved = moveCards(start, ids, { to: 'discard' });
      return moved ? changed(tableReducer(moved, { type: 'setRemovedFromGame', ids, removedFromGame: true }), { names }) : null;
    }
    // Rudolph Ransom Devious Captain (#3018): the choice changes no card.
    if (step.kind === 'choose') return { table: start, paid: { step, names } };
    // Covenant (#2398): the picked cards of the discard pile set apart there, removed from the game.
    if (step.kind === 'remove') return changed(tableReducer(start, { type: 'setRemovedFromGame', ids, removedFromGame: true }), { names });
    // Grav-Plating Trap (#2403): the picked card the player commands, destroyed: from in play to the discard pile.
    if (step.kind === 'destroy') {
      const moved = moveCards(start, ids, { to: 'discard' });
      return moved ? changed(moved, { names }) : null;
    }
    return null;
  }
  const names = [sourceName];
  // Borg Nanoprobes (#2013): the source to the discard pile, the core destroy of `CostUseEffect` `'destroy'`. A
  // trigger's discard and kill of its own card move it there too (#1835, #2148).
  if (step.kind === 'destroy' || step.kind === 'kill' || (step.kind === 'discard' && step.of.kind === 'thisCard')) {
    // Straight and Steady (#2554): "the number of cards on this event", counted before the move takes them along.
    const onThis = step.kind === 'destroy' ? (findInstanceAnywhere(start, sourceId)?.instance.placedOn?.length ?? 0) : 0;
    return changed(tableReducer(start, { type: 'move', id: sourceId, to: 'discard' }), { names, ...(onThis ? { onThis } : {}) });
  }
  if (step.kind === 'remove') {
    // Fel Hands-on (#2197): "remove him from the game", to the discard pile and set apart there.
    const moved = tableReducer(start, { type: 'move', id: sourceId, to: 'discard' });
    if (moved === start) return null;
    return changed(tableReducer(moved, { type: 'setRemovedFromGame', ids: [sourceId], removedFromGame: true }), { names });
  }
  // Signs of Sentience (#2555): "Reveal your hand": no card moves, and the record counts the cards that pass the test.
  if (step.kind === 'reveal' && step.of.kind === 'hand') {
    const { counting } = step.of;
    return {
      table: start,
      paid: {
        step,
        names: [],
        revealedCount: start.hand.filter((c) => downloadTakes({ test: counting }, c.card)).length,
        revealedOf: step.of.countText,
      },
    };
  }
  // U.S.S. Oberth (#2175): "reveal this card from hand". The card stays in the hand; only the record changes.
  if (step.kind === 'reveal') return start.hand.some((c) => c.id === sourceId) ? { table: start, paid: { step, names } } : null;
  if (step.kind === 'place') {
    // Andro (#3052): the cards present with him as the place took him out of play, for "present" after it.
    const left = step.to.kind === 'drawDeckTop' ? (group ?? []).filter((c) => c.id !== sourceId).map((c) => c.id) : [];
    return changed(placedTo(start, [sourceId], step.to, sourceId), { names, ...(left.length ? { leftPresent: left } : {}) });
  }
  if (step.kind === 'stop') {
    // Krim Thoughtful Tactician (#2026): "stop this personnel", refused when the card is already stopped, as a
    // trigger's stop of its own card is.
    // One that cannot be stopped this turn (#3090) pays it neither.
    if (findInstanceAnywhere(start, sourceId)?.instance.stopped || cannotBeStoppedOn(start, sourceId)) return null;
    // Kes Getting Back (#2982): she and each unstopped personnel present, the card first.
    const ids = step.of.kind === 'thisAndPresent' ? [sourceId, ...unstoppedPresentWith(start, sourceId)] : [sourceId];
    return changed(tableReducer(start, { type: 'setStopped', ids, stopped: true }), {
      names: step.of.kind === 'thisAndPresent' ? ids.map((id) => cardName(start, id)) : names,
    });
  }
  if (step.kind === 'return') {
    // "return him to his owner's hand" (#2021): the source to the hand, and the ship it was aboard, for "that ship".
    const ship = shipAboardOf(start, sourceId);
    return changed(tableReducer(start, { type: 'move', id: sourceId, to: 'hand' }), { names, ...(ship ? { aboard: ship.id } : {}) });
  }
  if (step.kind === 'discard') {
    // "Discard four cards from the top of your deck" (#2012): the whole count, or not at all; the same move as a
    // `discard` instruction's of the top of the deck.
    if (step.of.kind !== 'drawDeckTop') return null;
    const top = start.drawDeck.slice(0, step.of.count);
    if (step.of.count < 1 || top.length < step.of.count) return null;
    const table = top.reduce<TableState>((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'discard' }), start);
    return changed(table, { names: top.map((c) => cardName(start, c.id)) });
  }
  // "Have him lose 2 Treachery" (#2984): the levels off the card itself until the end of the turn, on the set primitive;
  // refused with fewer levels on the table, "You cannot play these cards unless you pay all of their costs".
  // "Make him lose all his skills (except Honor)" (#3273): a loss of all skills save those, on the same primitive; refused
  // when it would take nothing, a cost that changes nothing.
  if (step.kind === 'lose' && 'allSkills' in step) {
    if (!losesASkill(start, sourceId, step.except)) return null;
    const title = rowCardTitleOf(findInstanceAnywhere(start, sourceId)?.instance.card ?? {});
    const table = setUntil(start, { title, sourceId, targetId: sourceId, changes: {}, ...allSkillsLoss(step.except) }, true);
    return { table, paid: { step, names } };
  }
  if (step.kind === 'lose') {
    if (skillLevelOnTableOf(start, sourceId, step.skill) < step.level) return null;
    const title = rowCardTitleOf(findInstanceAnywhere(start, sourceId)?.instance.card ?? {});
    const reducedSkills = Array<string>(step.level).fill(step.skill);
    const table = setUntil(start, { title, sourceId, targetId: sourceId, changes: {}, reducedSkills }, true);
    return { table, paid: { step, names } };
  }
  // A choice is always a pick, paid above.
  if (step.kind === 'choose') return null;
  // "Lose 5 points" (#2020): refused at a score of 0, "you must have points to lose to pay this cost" (Play and Draw
  // Cards › Paying Costs, p. 8); a lower score pays it and falls to 0.
  // A trigger's (#2186, Jean-Luc Picard Bearer of Ill Tidings) is paid at 0 too, losing 0 (`loseAtZero`).
  if (step.kind === 'score') {
    if (step.points >= 0 || (start.score < 1 && !payment.loseAtZero)) return null;
    const table = tableReducer(start, { type: 'adjustScore', delta: step.points });
    const lost = start.score - table.score;
    return lost > 0 || payment.loseAtZero ? { table, paid: { step, names: [], lostPoints: lost } } : null;
  }
  unhandledKind(step);
  return null;
}
