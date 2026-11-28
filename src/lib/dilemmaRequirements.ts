// The reader of a dilemma's requirements (#1978), the bold runs of its game text that the card data's
// `Requirements` column carries from `data/dilemma_requirements.tsv` (see `dilemmaRequirementsRule.js`).
// It imports nothing from the practice table.
import { requirementRuns } from './dilemmaRequirementsRule.js';

/**
 * The requirement runs of the dilemma of `row`, lowercased like every column, or `undefined` when the
 * row has none: a dilemma with no bold, one newer than the file, a playtest card, and a card of a game
 * saved before #1978 all read the same, and a reader falls back to its rule for the plain text.
 */
export function dilemmaRequirementsOf(row: { requirements?: unknown } | null | undefined): string[] | undefined {
  const value = row?.requirements;
  if (typeof value !== 'string') return undefined;
  const runs = requirementRuns(value);
  return runs.length > 0 ? runs : undefined;
}
