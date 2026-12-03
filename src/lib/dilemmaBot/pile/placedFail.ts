import type { PlacedFail } from './model';
import { modelOf } from './registry';

/** What the dilemmas placed on a failed attempt's mission do to the fail (#2198): begin the discard segment. */
export interface PlacedFailResult {
  beginDiscard: boolean;
}

/**
 * The `attempt.failed` hooks of the dilemmas placed on the mission of a failed attempt (#2198, 5.c), from their card
 * names: each model's hook once, with its copies, in the order of the names. A name the registry lacks has no hook.
 */
export function placedFailOf(names: ReadonlyArray<string>): PlacedFailResult {
  const copies = new Map<NonNullable<ReturnType<typeof modelOf>>, number>();
  for (const name of names) {
    const model = modelOf(name);
    if (model) copies.set(model, (copies.get(model) ?? 0) + 1);
  }
  const result: PlacedFailResult = { beginDiscard: false };
  const fail: PlacedFail = { beginDiscard: () => void (result.beginDiscard = true) };
  for (const [model, n] of copies) model.placed?.['attempt.failed']?.(fail, n);
  return result;
}
