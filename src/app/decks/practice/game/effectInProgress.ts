// The effect in progress on the table (#2220): `TableState.effect`. The model sets it where an effect starts,
// advances it where a stage is recorded, and clears it at each end, so `pending.ts` reads it and walks no record.
// An undo and a redo bring back the table, and the field with it.

import type { EffectInProgress, OrderInProgress, PlayInProgress, TableState, TriggerInProgress } from '../tableReducer';
import type { GameAction, GameState } from './state';
import {
  type ChargeTarget,
  type EffectStepRecord,
  type PlayEffectRecord,
  type RecordEntry,
  isIndex,
  moveCosts,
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
// a cost, with its own record of its effect.
function playsAdded(entry: RecordEntry, index: number, previous: RecordEntry | undefined): PlayInProgress[] {
  if (entry.kind !== 'move') return [];
  const before = previous?.kind === 'move' ? previous.moves : [];
  return entry.moves.flatMap((move, m) => {
    const costs = moveCosts(move);
    if (!costs) return [];
    const had = before[m] ? moveCosts(before[m]) : null;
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
