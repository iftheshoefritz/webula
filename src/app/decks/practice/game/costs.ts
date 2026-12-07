// The costs and the charges (#2219): a correction of a charge, a change of the turn's limit, the choices of a
// play's cost (personnel, a download, a use of a card, a discard), a Dismiss, and the cost of an order or an
// ability (`costPaid`).

import { CardInstance, findInstanceAnywhere, TableState, tableReducer } from '../tableReducer';
import { costPlayOf } from '../../../../lib/playCost';
import { costPartsOf, costPickCount, OrderCost, OrderCostPart, partNeedsPick } from '../../../../lib/orderModels';
import { costCandidates, shipAboardOf } from '../orders';
import { choiceDiscardTop, isCountedChoice, isDownloadChoice, isPersonnelChoice } from '../../../../lib/costModels/model';
import { chosenPersonnel, personnelChoiceDelta } from '../personnelChoice';
import type { CostUse } from '../../../../lib/costModels/model';
import { cappedLimit } from '../../../../lib/costModels/registry';
import { type ChargeTarget, type RecordEntry, type OrderCostRecord, isIndex, sameTarget } from './record/entries';
import { cardName } from './record/entryFor';
import { type RecordCharge, abilityUsable, effectiveRecord, entryCharges, pendingDiscountsOf, tableLimits, turnChoiceTaken, turnCounterLimit, uncappedTurnCounterLimit } from './record/facts';
import type { GameState } from './state';
import { playedCardOnTable } from './pending';

// The counters the uses taken on `charge` took off (#1713).
const usedAmount = (charge: RecordCharge): number => (charge.uses ?? []).reduce((sum, u) => (u.used ? sum + u.amount : sum), 0);

// The entry of a correction of a charge, or null when the action names no charge or changes nothing.
// A cost below 0 is 0.
// A counted choice's correction (#1695) names its count, and makes an entry when only the count changes.
export function chargeCorrectionEntry(
  state: GameState,
  action: { target: ChargeTarget; cost: number; source?: string; count?: number; named?: string }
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
  const takesChoice = !!action.source && action.source === charge.source?.title && !!choice && !isCountedChoice(choice) && !charge.choiceTaken;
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
export function downloadForChargeState(state: GameState, action: { ids: string[]; source: string; target: ChargeTarget; order?: string[] }): GameState {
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
    [...slot.awayTeam, ...slot.ships.flatMap((ship) => ship.crew ?? [])].some((c) => c.id === use.id && c.card?.type === 'personnel' && !c.stopped)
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
      revealed: { id: top.id, name: cardName(state.table, top.id), dissident: play.type === 'personnel' && (play.keywords ?? []).includes('dissident') },
      turn: state.table.turn,
      segment: state.table.segment,
    };
    return { table: state.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
  }
  const table = tableReducer(
    state.table,
    use.effect === 'destroy' ? { type: 'move', id: use.id, to: 'discard' } : { type: 'setStopped', ids: [use.id], stopped: true }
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
// takes back the name only. The first name is the `nameCard` step of the card's play (#2114), recorded in the play's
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

// The payment of the cost `cost` of the ability of the card `sourceId`, named `sourceName`, for an order or an
// attempt ability (#1957). The parts are paid in their order (#2012), each on the table the parts before it left, its
// candidates read there with `groupOf` of that table, the source's group. Each part that takes a pick takes the next
// of `picks`, one per such part, or `ids` for a cost with one; a payment with a wrong pick, a part that cannot be
// paid, or a part that changes nothing is refused whole (null), so the state stays unchanged: "You cannot play these
// cards unless you pay all of their costs" (Play and Draw Cards › Paying Costs, p. 8). The new table and what the
// cost did, for the log: a one-part cost's record as before, a list's with the record of each part. `action.option` is
// the option of a part with options (#2016).
export function costPaid(
  start: TableState,
  cost: OrderCost,
  sourceId: string,
  sourceName: string,
  groupOf: (table: TableState) => CardInstance[] | undefined,
  action: { ids?: string[]; picks?: string[][]; option?: number },
): { table: TableState; record?: OrderCostRecord } | null {
  const parts = costPartsOf(cost);
  const pickCount = parts.filter(partNeedsPick).length;
  const picks: unknown[] = Array.isArray(action.picks) ? action.picks : action.ids !== undefined ? [action.ids] : [];
  if (pickCount > 0 && picks.length !== pickCount) return null;
  let table = start;
  let next = 0;
  const records: OrderCostRecord[] = [];
  for (const part of parts) {
    const pick = partNeedsPick(part) ? picks[next++] : undefined;
    const paid = costPartPaid(table, part, sourceId, sourceName, groupOf(table), Array.isArray(pick) ? pick : undefined, action.option);
    if (!paid) return null;
    table = paid.table;
    if (paid.record) records.push(paid.record);
  }
  const record = Array.isArray(cost) ? { parts: records } : records[0];
  return { table, ...(record ? { record } : {}) };
}

// The payment of one part of a cost on `start`: the pick `ids` must be `costPickCount` distinct cards of the part's
// candidates, or it is refused (null), and a payment that changes nothing is refused too. A part with options (#2016)
// needs `option`, an index of its options: the pick is then the count of that option, all of its candidates, so a
// pick that mixes the options, or has the other option's count, is refused.
function costPartPaid(
  start: TableState,
  cost: OrderCostPart,
  sourceId: string,
  sourceName: string,
  group: CardInstance[] | undefined,
  pick: string[] | undefined,
  option: number | undefined,
): { table: TableState; record?: OrderCostRecord } | null {
  let table = start;
  if (partNeedsPick(cost)) {
    const chosen = cost.kind === 'discardFromHandChoice' ? (isIndex(option) ? cost.options[option] : undefined) : undefined;
    if (cost.kind === 'discardFromHandChoice' && !chosen) return null;
    const ids = Array.isArray(pick) ? [...new Set(pick)] : [];
    const allowed = new Set(costCandidates(start, cost, sourceId, group, option).map((c) => c.id));
    const count = costPickCount(cost, option);
    if (count < 1 || ids.length !== count || ids.length !== (pick?.length ?? 0) || !ids.every((id) => allowed.has(id))) return null;
    const names = ids.map((id) => cardName(start, id));
    let record: OrderCostRecord;
    if (cost.kind === 'discardFromHand' || cost.kind === 'discardFromHandChoice') {
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'discard' }), table);
      record = { discarded: names, ...(chosen ? { option: chosen.text } : {}) };
    } else if (cost.kind === 'stopPersonnel') {
      table = tableReducer(table, { type: 'setStopped', ids, stopped: true });
      record = { stopped: names };
    } else if (cost.kind === 'placeFromDiscardOnThis' || cost.kind === 'placeFromHandOnThis') {
      // A card placed on an event from the discard pile or the hand is not in play: the `move` sets its
      // `notInPlay` (#1943).
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: { zone: 'on', targetId: sourceId } }), table);
      record = { placedOnThis: names };
    } else {
      table = ids.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'bottom' }), table);
      record = { placed: names };
    }
    return table === start ? null : { table, record };
  }
  if (cost.kind === 'placeThisOnBottom') {
    table = tableReducer(table, { type: 'move', id: sourceId, to: 'drawDeck', position: 'bottom' });
    return table === start ? null : { table, record: { placed: [sourceName] } };
  }
  if (cost.kind === 'destroyThis') {
    // Borg Nanoprobes (#2013): the source to the discard pile, the core destroy of `CostUseEffect` `'destroy'`.
    table = tableReducer(table, { type: 'move', id: sourceId, to: 'discard' });
    return table === start ? null : { table, record: { destroyed: [sourceName] } };
  }
  if (cost.kind === 'stopThis') {
    // Krim Thoughtful Tactician (#2026): "stop this personnel", refused when the card is already stopped, as the
    // trigger cost `stopSelf` is.
    if (findInstanceAnywhere(start, sourceId)?.instance.stopped) return null;
    table = tableReducer(table, { type: 'setStopped', ids: [sourceId], stopped: true });
    return table === start ? null : { table, record: { stopped: [sourceName] } };
  }
  if (cost.kind === 'returnThisToHand') {
    // "return him to his owner's hand" (#2021): the source to the hand, and the ship it was aboard, for "that ship".
    const ship = shipAboardOf(start, sourceId);
    table = tableReducer(table, { type: 'move', id: sourceId, to: 'hand' });
    return table === start ? null : { table, record: { returned: [sourceName], ...(ship ? { aboard: ship.id } : {}) } };
  }
  // "Discard four cards from the top of your deck" (#2012): the whole count, or not at all; the same move as a
  // `discardTop` step's.
  if (cost.kind === 'discardTop') {
    const top = start.drawDeck.slice(0, cost.count);
    if (cost.count < 1 || top.length < cost.count) return null;
    table = top.reduce<TableState>((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'discard' }), table);
    return table === start ? null : { table, record: { discardedTop: top.map((c) => cardName(start, c.id)) } };
  }
  // "Lose 5 points" (#2020): refused at a score of 0, "you must have points to lose to pay this cost" (Play and Draw
  // Cards › Paying Costs, p. 8); a lower score pays it and falls to 0.
  if (cost.kind === 'losePoints') {
    if (cost.count < 1 || start.score < 1) return null;
    table = tableReducer(table, { type: 'adjustScore', delta: -cost.count });
    const lost = start.score - table.score;
    return lost > 0 ? { table, record: { lostPoints: lost } } : null;
  }
  return { table };
}
