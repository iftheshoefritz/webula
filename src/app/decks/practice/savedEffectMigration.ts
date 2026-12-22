// The migration of a save from before an effect in progress was a field of the table (`TableState.effect`, #2220):
// an order before version 3, a trigger before version 4, the plays of the segment before version 5, and the play and
// progress of the resolving card before version 6 (#2594). It runs, once,
// the walk of the record that found the effect before, on the restored table and on each undo and redo snapshot with
// the record as it stood there, so a game saved mid-effect restores with its picker, and an undo after the restore
// still finds it. This module is the only place that walks the record for an effect in progress; the game model
// reads the field.

import { orderModelOf, orderStagesOf } from '../../../lib/orderModels';
import {
  entrySegment,
  isIndex,
  isPlayEffectRecord,
  moveCosts,
  moveEffects,
  sameTarget,
  type ChargeTarget,
  type EffectStepRecord,
  type PlayEffectRecord,
  type RecordEntry,
} from './game/record/entries';
import { effectiveRecord } from './game/record/facts';
import { isOrderUsed, isTriggerUsed, orderChoicesOf, triggerStagesOf } from './game/pending';
import { withOrderInProgress, withPlaysInProgress, withResolvingInProgress, withTriggerInProgress } from './game/effectInProgress';
import { cardName } from './game/record/entryFor';
import type { RedoStep } from './game/state';
import type { OrderInProgress, PlayInProgress, ResolvingInProgress, TableState, TriggerInProgress } from './tableReducer';
import { isTriggerTarget } from './game/record/entries';
import { sameTriggerTarget } from './triggers';
import { triggerRowsOf } from '../../../lib/triggers';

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
    .flatMap((e) =>
      e.kind === 'triggerEffect' && isTriggerTarget(e.target) && sameTriggerTarget(e.target, own.target) && isPlayEffectRecord(e.effect)
        ? e.effect.steps
        : [],
    );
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
    if (!triggerStagesOf(row, steps)[steps.length]) return undefined;
    return { entry: i, target: entry.target, card: entry.card, steps };
  }
  return undefined;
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
          : [],
    );
  const records = [...(own ? [own] : []), ...later];
  const condition = records.find((r) => r.condition !== undefined)?.condition;
  return { ...(condition ? { condition } : {}), steps: records.flatMap((r) => r.steps) };
}

// The plays of the current turn's play and draw as the walk of version 4 found them, in the effective record (a
// cancelled play is none), oldest first, each with its record: the walk read the latest.
function playsInProgressOf(table: TableState, record: RecordEntry[]): PlayInProgress[] {
  if (table.segment !== 'playAndDraw') return [];
  const log = effectiveRecord(record);
  const plays: PlayInProgress[] = [];
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.turn !== table.turn || entrySegment(entry) !== 'playAndDraw') break;
    if (entry.kind !== 'move') continue;
    for (let m = entry.moves.length - 1; m >= 0; m--) {
      const move = entry.moves[m];
      const costs = moveCosts(move);
      if (!costs) continue;
      for (let c = costs.length - 1; c >= 0; c--) {
        if (costs[c] === null) continue;
        const target = { entry: i, move: m, card: c };
        const { condition, steps } = playEffectRecordOf(log, target);
        plays.unshift({ target, card: move.cards[c] ?? '', to: move.to, ...(condition ? { condition } : {}), steps });
      }
    }
  }
  return plays;
}

// The play of the resolving card `name` as the walk of version 5 found it: the last move into the resolving zone in the
// effective record, with its charge, and whether it came from the discard pile. The zone held one card, and undo drops
// the later entries, so that move was this card's.
function resolvingPlayOf(record: RecordEntry[], name: string): Pick<ResolvingInProgress, 'play' | 'fromDiscard'> {
  const log = effectiveRecord(record);
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.kind !== 'move') continue;
    for (let m = entry.moves.length - 1; m >= 0; m--) {
      const move = entry.moves[m];
      if (move.to.kind !== 'resolving') continue;
      const c = move.cards.lastIndexOf(name);
      const cost = c >= 0 ? moveCosts(move)?.[c] : null;
      return {
        ...(typeof cost === 'number' ? { play: { entry: i, move: m, card: c } } : {}),
        ...(move.from.kind === 'discard' ? { fromDiscard: true as const } : {}),
      };
    }
  }
  return {};
}

// The stage records of the resolving card `name` as the walk of version 5 found them: its records after the latest
// move of a card into the zone, a `resolveDrew` of before #1863 counting as a draw stage (These Are The Voyages' first).
function resolvingStepsOf(log: RecordEntry[], name: string): EffectStepRecord[] {
  const steps: EffectStepRecord[] = [];
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry.kind === 'effectStep' || entry.kind === 'resolveDrew') {
      if (entry.event !== name || (entry.kind === 'effectStep' && entry.ended)) break;
      steps.unshift(
        entry.kind === 'effectStep'
          ? entry.step
          : {
              step: 'draw',
              count: entry.count,
              ...(entry.personnel !== undefined ? { personnel: entry.personnel } : {}),
              ...(entry.personnelCost !== undefined ? { personnelCost: entry.personnelCost } : {}),
            },
      );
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
  return steps;
}

// The records of the resolving cards (a save before version 6 holds one at most) as the walks of version 5 found them.
function resolvingInProgressOf(table: TableState, log: RecordEntry[]): ResolvingInProgress[] {
  return table.resolving.map((c) => {
    const name = cardName(table, c.id);
    return { id: c.id, ...resolvingPlayOf(log, name), steps: resolvingStepsOf(log, name) };
  });
}

// `table` with the effects in progress that the record `log` holds, of the kinds a save of `version` lacks.
const withEffectOfRecord = (table: TableState, log: RecordEntry[], version: number): TableState => {
  const ordered = version < 3 ? withOrderInProgress(table, orderInProgressOf(table, log)) : table;
  const triggered = version < 4 ? withTriggerInProgress(ordered, triggerInProgressOf(ordered, log)) : ordered;
  const played = version < 5 ? withPlaysInProgress(triggered, playsInProgressOf(triggered, log)) : triggered;
  return version < 6 ? withResolvingInProgress(played, resolvingInProgressOf(played, log)) : played;
};

// A restored game of `version`, before 6, with its effects in progress on the table, on each undo snapshot (the table
// before the entry it belongs to, so with the record before it) and on each redo table (with the record and the redo
// entries up to it).
export function withSavedEffects<G extends { table: TableState; log: RecordEntry[]; undo: TableState[]; redo: RedoStep[] }>(
  game: G,
  version: number,
): G {
  const { log, undo, redo } = game;
  const firstUndo = log.length - undo.length;
  return {
    ...game,
    table: withEffectOfRecord(game.table, log, version),
    undo: undo.map((table, k) => withEffectOfRecord(table, log.slice(0, firstUndo + k), version)),
    redo: redo.map((step, j) => ({
      ...step,
      table: withEffectOfRecord(
        step.table,
        [
          ...log,
          ...redo
            .slice(j)
            .reverse()
            .map((s) => s.entry),
        ],
        version,
      ),
    })),
  };
}
