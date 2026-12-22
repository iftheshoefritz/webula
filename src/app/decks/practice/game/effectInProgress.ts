// The effect in progress on the table (#2220): `TableState.effect`. The model sets it where an effect starts,
// advances it where a stage is recorded, and clears it at each end, so `pending.ts` reads it and walks no record.
// An undo and a redo bring back the table, and the field with it.

import {
  type EffectInProgress,
  type OrderInProgress,
  type PlayInProgress,
  type ResolvingDriver,
  type ResolvingHeld,
  type ResolvingInProgress,
  type ResolvingUse,
  type TableState,
  type TriggerInProgress,
  resolvingTop,
} from '../tableReducer';
import { cardName } from './record/entryFor';
import type { GameAction, GameState } from './state';
import {
  type ChargeTarget,
  type EffectStepRecord,
  type PlayEffectRecord,
  type RecordEntry,
  type TriggerTarget,
  isIndex,
  moveCosts,
  playCostsOf,
  moveEffects,
  sameTarget,
} from './record/entries';

// The table with the effect of `kind` set to `value`, or cleared when it is undefined. The same table when nothing
// changes; a table with no effect left has no `effect` field.
function withEffectOf<K extends keyof EffectInProgress>(table: TableState, kind: K, value: EffectInProgress[K] | undefined): TableState {
  if (!value && !table.effect?.[kind]) return table;
  const { [kind]: _cleared, ...rest } = table.effect ?? {};
  const effect: EffectInProgress = value ? { ...rest, [kind]: value } : rest;
  if (Object.keys(effect).length === 0) {
    const { effect: _none, ...without } = table;
    return without;
  }
  return { ...table, effect };
}

// The table with its order in progress set, or cleared when `order` is undefined.
export const withOrderInProgress = (table: TableState, order: OrderInProgress | undefined): TableState =>
  withEffectOf(table, 'order', order);

// The table with its trigger in progress set, or cleared when `trigger` is undefined.
export const withTriggerInProgress = (table: TableState, trigger: TriggerInProgress | undefined): TableState =>
  withEffectOf(table, 'trigger', trigger);

// The table with the plays of its segment set, or cleared when there are none.
export const withPlaysInProgress = (table: TableState, plays: PlayInProgress[] | undefined): TableState =>
  withEffectOf(table, 'plays', plays?.length ? plays : undefined);

// The table with the records of its resolving cards set (#2594), or cleared when there are none.
export const withResolvingInProgress = (table: TableState, resolving: ResolvingInProgress[] | undefined): TableState =>
  withEffectOf(table, 'resolving', resolving?.length ? resolving : undefined);

// The record of the top card of the resolving zone (#2594): its own, or an empty one for a card with none, such as a
// card of a hand-built table. Null when nothing resolves.
export function resolvingTopRecord(table: TableState): ResolvingInProgress | null {
  const top = resolvingTop(table);
  if (!top) return null;
  return table.effect?.resolving?.find((r) => r.id === top.id) ?? { id: top.id, steps: [] };
}

// The effect in progress that resolves the top resolving card (#2595): the order or trigger that played the interrupt,
// or null for a card its resolve model drives, and when nothing resolves.
export const resolvingDriverOf = (table: TableState): ResolvingDriver | null => resolvingTopRecord(table)?.driver ?? null;

// The index of the entry of the top resolving card's play (#2596), whose `played` event opens its response window: the
// use that played an interrupt, or the charged move of an event. None when nothing resolves, for an uncharged move into
// the zone (a fix), and for an interrupt of a save from before #2596.
export function resolvingPlayEntryOf(table: TableState): number | undefined {
  const own = resolvingTopRecord(table);
  return own?.use?.entry ?? own?.play?.entry;
}

// The table with the record of the resolving card `id` naming its `use` (#2596) and its `driver` (#2595), when one drives
// it, with no play and no step. The same table when the card is not in the zone.
export function withResolvingUse(table: TableState, id: string, use: ResolvingUse, driver?: ResolvingDriver): TableState {
  if (!table.resolving.some((c) => c.id === id)) return table;
  const kept = (table.effect?.resolving ?? []).filter((r) => r.id !== id);
  return withResolvingInProgress(table, [...kept, { id, ...(driver ? { driver } : {}), use, steps: [] }]);
}

// The table with the order or trigger in progress that drives the resolving card `id` held on its record (#2675), out of
// `EffectInProgress`, while a response's card resolves on top of it: `pendingOrderOf` and `pendingTriggerOf` read the
// top card's alone, so a trigger's interrupt answered by another trigger's interrupt keeps its own trigger in progress.
// The same table when nothing in progress drives that card.
export function withEffectHeld(table: TableState, id: string): TableState {
  const own = table.effect?.resolving?.find((r) => r.id === id);
  const driver = own?.driver;
  if (!own || !driver) return table;
  const order = driver.kind === 'order' && table.effect?.order?.entry === driver.entry ? table.effect.order : undefined;
  const trigger =
    driver.kind === 'trigger' && table.effect?.trigger && sameOffer(table.effect.trigger.target, driver.target)
      ? table.effect.trigger
      : undefined;
  if (!order && !trigger) return table;
  const held: ResolvingHeld = { ...own.held, ...(order ? { order } : {}), ...(trigger ? { trigger } : {}) };
  const recorded = withResolvingInProgress(
    table,
    (table.effect?.resolving ?? []).map((r) => (r.id === id ? { ...r, held } : r)),
  );
  const cleared = order ? withOrderInProgress(recorded, undefined) : recorded;
  return trigger ? withTriggerInProgress(cleared, undefined) : cleared;
}

// Whether two offers' addresses are the same offer, as `sameTriggerTarget` (`triggers.ts`, which imports this module).
const sameOffer = (a: TriggerTarget, b: TriggerTarget): boolean =>
  a.entry === b.entry && a.source === b.source && a.row === b.row && a.event === b.event && a.action === b.action && !!a.rule === !!b.rule;

// The table with the effect in progress the top resolving card holds (#2675, `withEffectHeld`) back in
// `EffectInProgress`, once the response on top of it has left. The same table when it holds none.
export function withEffectRestored(table: TableState): TableState {
  const own = resolvingTopRecord(table);
  if (!own?.held) return table;
  const { held, ...rest } = own;
  const recorded = withResolvingInProgress(
    table,
    (table.effect?.resolving ?? []).map((r) => (r.id === own.id ? rest : r)),
  );
  const ordered = held.order ? withOrderInProgress(recorded, held.order) : recorded;
  return held.trigger ? withTriggerInProgress(ordered, held.trigger) : ordered;
}

// The table with `steps` added to the record of the top resolving card (#2594). The cards beneath keep theirs.
export function withResolvingSteps(table: TableState, steps: EffectStepRecord[]): TableState {
  const own = resolvingTopRecord(table);
  if (!own) return table;
  const kept = table.effect?.resolving ?? [];
  const next = { ...own, steps: [...own.steps, ...steps] };
  return withResolvingInProgress(
    table,
    kept.some((r) => r.id === own.id) ? kept.map((r) => (r.id === own.id ? next : r)) : [...kept, next],
  );
}

// The table with `steps` added to the record of the play at `target` (#1800), and the condition of the first record
// that has one. The same table when no play of the segment is at `target`.
export function withPlaySteps(
  table: TableState,
  target: ChargeTarget,
  steps: EffectStepRecord[],
  condition?: PlayEffectRecord['condition'],
): TableState {
  const plays = table.effect?.plays;
  if (!plays?.some((p) => sameTarget(p.target, target))) return table;
  return withPlaysInProgress(
    table,
    plays.map((p) =>
      sameTarget(p.target, target)
        ? { ...p, ...(p.condition === undefined && condition !== undefined ? { condition } : {}), steps: [...p.steps, ...steps] }
        : p,
    ),
  );
}

// The ends a table action makes (#2220): an order ends with its orders segment, and with the turn; a trigger with the
// turn; the plays of the play and draw segment with that segment, and with the turn.
export function withEffectEnds(before: TableState, after: TableState): TableState {
  const turnEnded = after.turn !== before.turn;
  let table = after;
  if (table.effect?.order && (table.segment !== 'orders' || turnEnded)) table = withOrderInProgress(table, undefined);
  if (table.effect?.trigger && turnEnded) table = withTriggerInProgress(table, undefined);
  if (table.effect?.plays && (table.segment !== 'playAndDraw' || turnEnded)) table = withPlaysInProgress(table, undefined);
  return table;
}

// The plays an entry holds that `previous`, the same entry before an amend, did not (#1800): each card of a move with
// a cost, with its own record of its effect. A held play (#2057) starts none: its landing, the entry after it, does.
function playsAdded(entry: RecordEntry, index: number, previous: RecordEntry | undefined): PlayInProgress[] {
  if (entry.kind !== 'move' || entry.held === true) return [];
  const before = previous?.kind === 'move' ? previous.moves : [];
  return entry.moves.flatMap((move, m) => {
    const costs = playCostsOf(move);
    if (!costs) return [];
    const had = before[m] ? playCostsOf(before[m]) : null;
    const effects = moveEffects(move);
    return costs.flatMap((cost, c): PlayInProgress[] => {
      if (cost === null || (had && had[c] !== null && had[c] !== undefined)) return [];
      const own = effects[c];
      return [
        {
          target: { entry: index, move: m, card: c },
          card: move.cards[c] ?? '',
          to: move.to,
          ...(own?.condition ? { condition: own.condition } : {}),
          steps: [...(own?.steps ?? [])],
        },
      ];
    });
  });
}

// The actions that put back a table as it was, with its plays: undo, redo, a restore, a deal and a reset.
const RESTORES: GameAction['type'][] = ['undo', 'redo', 'restore', 'reset', 'resetWithPiles'];

/**
 * The plays of the segment after an action (#1800, #2220), from the entries it added and the last one it amended
 * only: each new play goes last, a Cancel of a play (`playCancelled`, #1728) takes it out. A play the list already
 * holds is not added again, so a reducer that calls itself adds each once.
 */
export function withPlaysRecorded(before: GameState, action: GameAction, after: GameState): GameState {
  if (after === before || after.log === before.log || RESTORES.includes(action.type)) return after;
  const first = Math.max(0, before.log.length - 1);
  const kept = after.table.effect?.plays ?? [];
  let plays = kept;
  for (let i = first; i < after.log.length; i++) {
    const entry = after.log[i];
    if (i < before.log.length && entry === before.log[i]) continue;
    if (entry.kind === 'playCancelled' && entry.target && isIndex(entry.target.entry) && entry.target.entry < i) {
      const target = entry.target;
      if (plays.some((p) => sameTarget(p.target, target))) plays = plays.filter((p) => !sameTarget(p.target, target));
      continue;
    }
    const added = playsAdded(entry, i, i < before.log.length ? before.log[i] : undefined).filter(
      (p) => !plays.some((q) => sameTarget(q.target, p.target)),
    );
    if (added.length) plays = [...plays, ...added];
  }
  if (plays === kept || after.table.segment !== 'playAndDraw') return after;
  return { ...after, table: withPlaysInProgress(after.table, plays) };
}

// The play of the card `id` into the resolving zone (#2594): the last move of its name into the zone among the entries
// from `first` on, with its charge and whether it came from the discard pile. No play when none of them moved it.
function resolvingPlayOf(table: TableState, log: RecordEntry[], first: number, id: string): Omit<ResolvingInProgress, 'steps'> {
  const name = cardName(table, id);
  for (let i = log.length - 1; i >= first; i--) {
    const entry = log[i];
    if (entry.kind !== 'move') continue;
    for (let m = entry.moves.length - 1; m >= 0; m--) {
      const move = entry.moves[m];
      if (move.to.kind !== 'resolving') continue;
      const c = move.cards.lastIndexOf(name);
      if (c < 0) continue;
      const cost = moveCosts(move)?.[c];
      return {
        id,
        ...(typeof cost === 'number' ? { play: { entry: i, move: m, card: c } } : {}),
        ...(move.from.kind === 'discard' ? { fromDiscard: true as const } : {}),
      };
    }
  }
  return { id };
}

/**
 * The records of the resolving cards after an action (#2594): a card that came into the zone gets a record with the
 * play its move's entry holds, found among the entries the action added or amended, as `withPlaysRecorded` finds a
 * play; a card that left by any path (the finish, Resolved, Cancel, Recall) loses its record, so a card that comes
 * back starts fresh. Undo, redo and a restore bring back the table with its records, and only the stale ones drop.
 */
export function withResolvingRecorded(before: GameState, action: GameAction, after: GameState): GameState {
  if (after === before) return after;
  const table = after.table;
  const kept = table.effect?.resolving ?? [];
  if (!table.resolving.length && !kept.length) return after;
  const restored = RESTORES.includes(action.type);
  const first = restored ? after.log.length : Math.max(0, before.log.length - 1);
  const records = table.resolving.map(
    (c) => kept.find((r) => r.id === c.id) ?? { ...resolvingPlayOf(table, after.log, first, c.id), steps: [] },
  );
  if (records.length === kept.length && records.every((r, i) => r === kept[i])) return after;
  return { ...after, table: withResolvingInProgress(table, records) };
}
