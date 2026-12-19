// The `reportsto:` values: which cards can be played at (report to) a headquarters, or in a deck with none, and the
// values a deck qualifies for.
//
// A headquarters' rule is in its mission's definition (`src/lib/cards/`), and a card's own "at your [HQ]
// {Mouth of the Wormhole}" in its text (#2106). A no-headquarters value, "Caretaker's Array Voyager", is an ability
// of the card that grants it (#2107). `playPlaces/headquarters.ts` reads them all.
//
// Card data is lowercased by useDataFetching, so all field comparisons are lowercase. A bracket token is read as
// `playPlaces/words.ts` says: an affiliation from the `affiliation` field, every other icon from `icons`.
//
// `getReportsToOptions` is the deck builder's `hqOptions`, and filterCards.ts reads it for `playable:currentDeck`.

import { grantedNoHeadquartersOptions, headquartersAdmits, headquartersTitles, noHeadquartersAdmits } from './playPlaces/headquarters';
import { titleMatches } from './playPlaces/words';

type CardRow = Record<string, any>;

export interface ReportsToOption {
  label: string;
  value: string;
}

// The `reportsto` values in display (mixed-case) form, used for the typeahead list: the headquarters with a rule in
// their definitions, and the no-headquarters values.
export const HQ_NAMES: string[] = [
  ...new Set([...headquartersTitles(), ...grantedNoHeadquartersOptions().map(({ option }) => option.name)]),
].sort((a, b) => a.localeCompare(b));

// A card matches a `reportsto` value if a no-headquarters value admits it, or the headquarters of that title does.
export function reportsToMatches(card: CardRow, match: string): boolean {
  return noHeadquartersAdmits(card, match) || headquartersAdmits(card, match);
}

/**
 * A card as `reportsToMatches` reads it: every field it tests a lowercased string, an absent one empty.
 * The practice table's cards are lowercased already; a row of the raw card data is not.
 */
export function hqRowOf(card: Record<string, unknown>): CardRow {
  const row: CardRow = { ...card };
  for (const field of ['name', 'type', 'unique', 'affiliation', 'icons', 'keywords', 'species', 'skills', 'class', 'gametext'])
    row[field] = String(card[field] ?? '').toLowerCase();
  return row;
}

/**
 * The `reportsto` values the deck qualifies for: each headquarters mission of the deck by its name, and each
 * no-headquarters value whose granting card is in the draw deck and whose mission is among the missions.
 */
export function getReportsToOptions(deckRows: CardRow[]): ReportsToOption[] {
  const missions = deckRows.filter((row) => row.pile === 'mission');
  const drawDeck = deckRows.filter((row) => row.pile === 'drawDeck');

  const options: ReportsToOption[] = missions
    .filter((row) => row.missiontype === 'h')
    .map((hq) => ({ label: hq.name, value: hq.name.toLowerCase() }));

  const granted = grantedNoHeadquartersOptions()
    .filter(
      ({ title, option }) =>
        drawDeck.some((row) => titleMatches(row, title)) && missions.some((row) => !!option.at && titleMatches(row, option.at)),
    )
    .map(({ option }) => ({ label: option.label, value: option.name.toLowerCase() }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return [...options, ...granted];
}
