// The affiliation of a card in play (#2025). A card can become another affiliation, as Mitena Haro Planted
// Observer does by her order, and "When a card becomes a different affiliation, it loses its previous affiliation"
// (How the Card Types Fit Together › Affiliations, p. 6). The instance keeps that affiliation in `keptAffiliation`
// and its `card` stays the printed row, which a save matches against the dealt deck.
//
// Every reader of a card in play reads the affiliation here: `inPlayRowOf` gives the printed row with the kept
// affiliation in place, and `affiliationOf` the affiliation alone. The table view (`viewCardOf`, `tableCardOf`) reads
// its rows through `inPlayRowOf`, so a reader of the view (`traitTest`, `hasAffiliation`, the cost facts, the
// attempt's requirement rules) sees the kept affiliation with no change of its own. A reader of a `CardInstance` in
// play calls `inPlayRowOf` in place of `instance.card`. A card outside play has no kept affiliation
// (`pruneOutOfPlay`), so the readers of the deck, the hand and the played card see the printed row.

import { regionsGainedOf } from '../../../lib/modifiers';
import { regionsOf } from '../../../lib/tableView';
import type { CardInstance } from './tableReducer';

/**
 * The row of a card as play reads it: the printed row, with the kept affiliation in place of the printed one. A
 * mission's row adds the Regions that the cards placed on it give (#2571, Spatial Reconfiguration's "This mission
 * gains Region: Delphic Expanse") to its keywords, in the form `regionsOf` parses, so every reader of its Regions (the
 * view's `regions`, the span of a move, the cost facts) sees them. A Region it has already is not added again.
 */
export function inPlayRowOf(c: Pick<CardInstance, 'card' | 'keptAffiliation'> & { placedOn?: CardInstance[] }): CardInstance['card'] {
  if (!c.card) return c.card;
  const row = c.keptAffiliation ? { ...c.card, affiliation: c.keptAffiliation } : c.card;
  if (!c.placedOn?.length || String(row.type ?? '').toLowerCase() !== 'mission') return row;
  const printed = regionsOf(String(row.keywords ?? ''));
  const gained = regionsGainedOf(c.placedOn.map((p) => p.card)).filter((r) => !printed.includes(r.toLowerCase()));
  if (!gained.length) return row;
  const keywords = String(row.keywords ?? '').trim();
  return { ...row, keywords: [keywords, ...gained.map((r) => `Region: ${r}.`)].filter(Boolean).join(' ') };
}

/** The affiliation of a card as play reads it, lowercased as the card data writes it; '' for none. */
export const affiliationOf = (c: Pick<CardInstance, 'card' | 'keptAffiliation'>): string =>
  String(inPlayRowOf(c)?.affiliation ?? '')
    .toLowerCase()
    .trim();

/** An affiliation as the card data writes it, for a label: "non-aligned" is "Non-Aligned". */
export const affiliationLabel = (affiliation: string): string =>
  affiliation.replace(/(^|[\s-])([a-z])/g, (_m, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
