// The effect in progress on the table (#2220): `TableState.effect`. The model sets it where an effect starts,
// advances it where a stage is recorded, and clears it at each end, so `pending.ts` reads it and walks no record.
// An undo and a redo bring back the table, and the field with it.

import type { OrderInProgress, TableState } from '../tableReducer';

// The table with its order in progress set, or cleared when `order` is undefined. The same table when nothing changes.
export function withOrderInProgress(table: TableState, order: OrderInProgress | undefined): TableState {
  if (!order && !table.effect?.order) return table;
  const { order: _cleared, ...rest } = table.effect ?? {};
  const effect = order ? { ...rest, order } : rest;
  if (Object.keys(effect).length === 0) {
    const { effect: _none, ...without } = table;
    return without;
  }
  return { ...table, effect };
}

// The ends a table action makes (#2220): an order ends with its orders segment, and with the turn.
export function withEffectEnds(before: TableState, after: TableState): TableState {
  const order = after.effect?.order;
  if (order && (after.segment !== 'orders' || after.turn !== before.turn)) return withOrderInProgress(after, undefined);
  return after;
}
