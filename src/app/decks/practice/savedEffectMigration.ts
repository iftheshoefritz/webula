// The migration of a save from before an effect in progress was a field of the table (`TableState.effect`, #2220):
// an order before version 3, a trigger before version 4. It runs, once, the walk of the record that found the
// effect before, on the restored table and on each undo and redo snapshot with the record as it stood there, so a
// game saved mid-order or mid-trigger restores with its picker, and an undo after the restore still finds it. This
// module is the only place that walks the record for an order or a trigger in progress; the game model reads the field.

import { orderModelOf, orderStagesOf } from '../../../lib/orderModels';
import { entrySegment, isPlayEffectRecord, type EffectStepRecord, type RecordEntry } from './game/record/entries';
import { isOrderUsed, isTriggerUsed, orderChoicesOf, triggerPlayerSteps } from './game/pending';
import { withOrderInProgress, withTriggerInProgress } from './game/effectInProgress';
import type { RedoStep } from './game/state';
import type { OrderInProgress, TableState, TriggerInProgress } from './tableReducer';
import { isTriggerTarget } from './game/record/entries';
import { sameTriggerTarget } from './triggers';
import { triggerRowsOf } from '../../../lib/triggers';
import { stagesOf } from '../../../lib/effectSteps';

// The stages the log holds for the order at `entry`: its own record, then each `orderEffect` entry that names it.
function orderRecordOf(log: RecordEntry[], entry: number): EffectStepRecord[] {
  const own = log[entry];
  if (!own || !isOrderUsed(own)) return [];
  const later = log
    .slice(entry + 1)
    .flatMap((e) => (e.kind === 'orderEffect' && e.target === entry && isPlayEffectRecord(e.effect) ? e.effect.steps : []));
  return [...own.effect.steps, ...later];
}

// The order in progress as the walk of version 2 found it: the latest `orderUsed` of the current turn's orders
// segment, while its record lacks a stage. The reader (`pendingOrderOf`) still checks that its card is somewhere.
function orderInProgressOf(table: TableState, log: RecordEntry[]): OrderInProgress | undefined {
  if (table.segment !== 'orders') return undefined;
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.turn !== table.turn || entrySegment(entry) !== 'orders') return undefined;
    if (entry.kind !== 'orderUsed') continue;
    if (!isOrderUsed(entry)) return undefined;
    const model = orderModelOf(entry.card, entry.order);
    if (!model) return undefined;
    const steps = orderRecordOf(log, i);
    if (!orderStagesOf(model, orderChoicesOf(steps))[steps.length]) return undefined;
    return { entry: i, id: entry.id, card: entry.card, order: entry.order, steps };
  }
  return undefined;
}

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

// The trigger in progress as the walk of version 3 found it: the latest `triggerUsed` of the current turn, while its
// record lacks a stage of its row.
function triggerInProgressOf(table: TableState, log: RecordEntry[]): TriggerInProgress | undefined {
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.turn !== table.turn) return undefined;
    if (entry.kind !== 'triggerUsed') continue;
    if (!isTriggerUsed(entry)) return undefined;
    const row = triggerRowsOf(entry.card)[entry.target.row];
    if (!row) return undefined;
    const steps = triggerRecordOf(log, i);
    if (!stagesOf(triggerPlayerSteps(row))[steps.length]) return undefined;
    return { entry: i, target: entry.target, card: entry.card, steps };
  }
  return undefined;
}

// `table` with the effects in progress that the record `log` holds, of the kinds a save of `version` lacks.
const withEffectOfRecord = (table: TableState, log: RecordEntry[], version: number): TableState => {
  const ordered = version < 3 ? withOrderInProgress(table, orderInProgressOf(table, log)) : table;
  return version < 4 ? withTriggerInProgress(ordered, triggerInProgressOf(ordered, log)) : ordered;
};

// A restored game of `version`, before 4, with its effects in progress on the table, on each undo snapshot (the table
// before the entry it belongs to, so with the record before it) and on each redo table (with the record and the redo
// entries up to it).
export function withSavedEffects<G extends { table: TableState; log: RecordEntry[]; undo: TableState[]; redo: RedoStep[] }>(game: G, version: number): G {
  const { log, undo, redo } = game;
  const firstUndo = log.length - undo.length;
  return {
    ...game,
    table: withEffectOfRecord(game.table, log, version),
    undo: undo.map((table, k) => withEffectOfRecord(table, log.slice(0, firstUndo + k), version)),
    redo: redo.map((step, j) => ({
      ...step,
      table: withEffectOfRecord(step.table, [...log, ...redo.slice(j).reverse().map((s) => s.entry)], version),
    })),
  };
}
