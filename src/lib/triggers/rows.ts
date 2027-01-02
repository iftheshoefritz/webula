// The builders of a trigger row (#3298, batch 5 of #3184), apart from `model.ts` so that a data half of an event kind
// (`events/`) may build rows: `model.ts` reads the registry of the event kinds as a value at load, so a data half imports
// nothing but types from it (`eventBoundary.test.ts`). This file imports types alone, and `model.ts` re-exports it.

import type { GameEventKind, TriggerEvent, TriggerExtra, TriggerInstruction, TriggerRow, TriggerSource } from './model';

/** A row with no title, which `defineCard` stamps: it waits for `event` of `kind` while its card is in `source`. */
export function triggerRow<K extends GameEventKind>(
  text: string,
  source: TriggerSource,
  event: TriggerEvent<K>,
  steps: TriggerInstruction[],
  extra: TriggerExtra = {},
): Omit<TriggerRow, 'title'> {
  return { text, source, event: event as unknown as TriggerEvent, steps, may: false, ...extra };
}

/** A row of `title` that waits for `event` of `kind` while its card is in `source`. */
export function trigger<K extends GameEventKind>(
  title: string,
  text: string,
  source: TriggerSource,
  event: TriggerEvent<K>,
  steps: TriggerInstruction[],
  extra: TriggerExtra = {},
): TriggerRow {
  return { title, ...triggerRow(text, source, event, steps, extra) };
}
