// The effect in progress on the table (#2220): `TableState.effect`. The model sets it where an effect starts,
// advances it where a stage is recorded, and clears it at each end, so `pending.ts` reads it and walks no record.
// An undo and a redo bring back the table, and the field with it.

import type { EffectInProgress, OrderInProgress, TableState, TriggerInProgress } from '../tableReducer';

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
export const withOrderInProgress = (table: TableState, order: OrderInProgress | undefined): TableState => withEffectOf(table, 'order', order);

// The table with its trigger in progress set, or cleared when `trigger` is undefined.
export const withTriggerInProgress = (table: TableState, trigger: TriggerInProgress | undefined): TableState => withEffectOf(table, 'trigger', trigger);

// The ends a table action makes (#2220): an order ends with its orders segment, and with the turn; a trigger with the
// turn.
export function withEffectEnds(before: TableState, after: TableState): TableState {
  const turnEnded = after.turn !== before.turn;
  let table = after;
  if (table.effect?.order && (table.segment !== 'orders' || turnEnded)) table = withOrderInProgress(table, undefined);
  if (table.effect?.trigger && turnEnded) table = withTriggerInProgress(table, undefined);
  return table;
}
