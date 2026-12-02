// The `reportsto:` values: which cards can be played at (report to) a headquarters, or in a deck with none.
//
// A headquarters' rule is in its mission's definition (`src/lib/cards/`), and a card's own "at your [HQ]
// {Mouth of the Wormhole}" in its text; `playPlaces/headquarters.ts` reads both (#2106). This file holds the four
// no-headquarters values only, until #2104's part 2 makes them abilities of the cards that grant them.
//
// Card data is lowercased by useDataFetching, so all field comparisons are lowercase. A bracket token is read as
// `playPlaces/words.ts` says: an affiliation from the `affiliation` field, every other icon from `icons`.

import { headquartersAdmits, headquartersTitles } from './playPlaces/headquarters';

type CardRow = Record<string, any>;
type HQPredicate = (card: CardRow) => boolean;

const isNA = (card: CardRow): boolean => card.affiliation.includes('non-aligned');
const isEquipment = (card: CardRow): boolean => card.type === 'equipment';

// The no-headquarters values, by their lowercased `reportsto` value.
const NO_HQ_PLAYABILITY: Record<string, HQPredicate> = {
  // Voyager no-HQ (Caretaker's Array Voyager)
  // "While this ship is at a [DQ] mission, you may play [Voy] personnel, [NA] personnel,
  //  and equipment aboard this ship."
  "caretaker's array voyager": (card) =>
    card.icons.includes('[voy]') || isNA(card) || isEquipment(card),

  // Equinox no-HQ (Caretaker's Array Equinox)
  // "While this ship is at a [DQ] mission, you may play [Voy] Treachery personnel,
  //  [NA] personnel, and equipment aboard this ship."
  "caretaker's array equinox": (card) =>
    (card.icons.includes('[voy]') && card.skills.includes('treachery')) ||
    (isNA(card) && card.type === 'personnel') ||
    isEquipment(card),

  // Khan/To Rule in Hell no-HQ (Ceti Alpha V Khan)
  // "You may play [NA] Genetically Enhanced personnel and equipment at this mission."
  'ceti alpha v khan': (card) =>
    (isNA(card) && card.keywords.includes('genetically enhanced') && card.type === 'personnel') ||
    isEquipment(card),

  // Relativity no-HQ (Prevent Historical Disruption Relativity)
  // "You may play [Fut][Fed] personnel and equipment aboard this ship."
  // Temporal ships may also report to the mission.
  'prevent historical disruption relativity': (card) =>
    (card.icons.includes('[fut]') && card.affiliation.includes('federation') && card.type === 'personnel') ||
    (card.keywords.includes('temporal') && card.type === 'ship') ||
    isEquipment(card),
};

// The no-headquarters values in display form, for the typeahead list.
const NO_HQ_NAMES = [
  "Caretaker's Array Equinox",
  "Caretaker's Array Voyager",
  'Ceti Alpha V Khan',
  'Prevent Historical Disruption Relativity',
];

// The `reportsto` values in display (mixed-case) form, used for the typeahead list: the headquarters with a rule in
// their definitions, and the no-headquarters values.
export const HQ_NAMES: string[] = [...headquartersTitles(), ...NO_HQ_NAMES].sort((a, b) => a.localeCompare(b));

// A card matches a `reportsto` value if a no-headquarters value admits it, or the headquarters of that title does.
export function reportsToMatches(card: CardRow, match: string): boolean {
  const predicate = NO_HQ_PLAYABILITY[match];
  if (predicate && predicate(card)) return true;
  return headquartersAdmits(card, match);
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
