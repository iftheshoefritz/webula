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

import type { CardInstance } from './tableReducer';

/** The row of a card as play reads it: the printed row, with the kept affiliation in place of the printed one. */
export function inPlayRowOf(c: Pick<CardInstance, 'card' | 'keptAffiliation'>): CardInstance['card'] {
  if (!c.keptAffiliation || !c.card) return c.card;
  return { ...c.card, affiliation: c.keptAffiliation };
}

/** The affiliation of a card as play reads it, lowercased as the card data writes it; '' for none. */
export const affiliationOf = (c: Pick<CardInstance, 'card' | 'keptAffiliation'>): string =>
  String(inPlayRowOf(c)?.affiliation ?? '')
    .toLowerCase()
    .trim();

/** An affiliation as the card data writes it, for a label: "non-aligned" is "Non-Aligned". */
export const affiliationLabel = (affiliation: string): string =>
  affiliation.replace(/(^|[\s-])([a-z])/g, (_m, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
