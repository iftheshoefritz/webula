// The headquarters' play rules (#2106): which cards a headquarters mission lets the player play there. Each rule is
// a `place` ability of the mission's definition (`src/lib/cards/`), its printed "You may play [Kli] cards, [NA]
// cards, and equipment at this mission." read by `atThisMissionCardsOf`; a card's own "You may play this personnel
// at your [HQ] {Mouth of the Wormhole}" is read from its text. The deck builder's `reportsto:` search
// (`reportsToMatches`), the table's play places and the completion effects read this one model.
//
// A deck with no headquarters has the `reportsto:` values of the cards that grant one (#2107), "While you do not
// command a headquarters mission, you may play this ship at {Caretaker's Array}.": a `reportsTo` field of a `place`
// ability, with the cards of the host clause the card prints. Only the deck builder reads them; the practice table reads
// the clause from the text of the card placed on its mission (#3259, `playPlacesOfRow`).
//
// The definitions import it (Saavik Seeking Possibilities, Olarra Chariot of Light), and it reads the definitions,
// so it reads them only when it is called, never while the modules load (`src/lib/cards/model.ts` says why).

import { indexOf } from '../cards';
import { placeClausesOf, type CardSpec, type PlaceCardRow } from './parse';
import type { NoHeadquartersOption, PlaceTable } from './index';
import { isHeadquarters, slotsWhere, specMatches, str, titleMatches, titleOf, typeOf } from './words';

/** A headquarters mission's rule: the cards it admits, and the icons a card gains while it reads them. */
interface HeadquartersRule {
  cards: CardSpec[];
  gains: ((card: PlaceCardRow) => string[])[];
}

let rules: Map<string, HeadquartersRule> | undefined;

/** The headquarters rules of the definitions, by the lowercased title of the mission. */
function headquartersRules(): Map<string, HeadquartersRule> {
  if (rules) return rules;
  rules = new Map();
  const ruleOf = (title: string): HeadquartersRule => {
    const key = title.toLowerCase();
    if (!rules!.has(key)) rules!.set(key, { cards: [], gains: [] });
    return rules!.get(key)!;
  };
  for (const m of indexOf('place')) {
    if (m.headquarters) ruleOf(m.title).cards.push(...m.headquarters);
    if (m.gains) ruleOf(m.title).gains.push(m.gains);
  }
  return rules;
}

/** The titles of the headquarters missions with a rule, as their definitions write them. */
export const headquartersTitles = (): string[] => indexOf('place').flatMap((m) => (m.headquarters ? [m.title] : []));

/** Whether the headquarters `title` (a whole title, lowercased) has a rule in the definitions. */
export const hasHeadquartersRule = (title: string): boolean => !!headquartersRules().get(title)?.cards.length;

/** The places of a card's own text. */
const ownPlacesOf = (card: PlaceCardRow) => placeClausesOf(str(card.gametext)).flatMap((c) => (c.kind === 'own' ? c.places : []));

/** The mission titles a card's own text plays it at: "at {Caretaker's Array}", "at your [HQ] {Mouth of the Wormhole}". */
const ownMissionsOf = (card: PlaceCardRow, headquarters: boolean): string[] =>
  ownPlacesOf(card).flatMap((p) => (p.kind === 'atMission' && p.title && (!headquarters || p.icons.includes('[hq]')) ? [p.title] : []));

/** The ships a card's own text plays it beside: "at the same mission as your {U.S.S. Voyager}". */
const ownSameMissionShipsOf = (card: PlaceCardRow): string[] =>
  ownPlacesOf(card).flatMap((p) => (p.kind === 'sameMissionAsShip' ? [p.title] : []));

/**
 * Whether `card` may be played at the headquarters mission `title` (lowercased, as `reportsto:` writes it): the
 * mission's rule admits it, or the card's own text names the mission.
 */
export function headquartersAdmits(card: PlaceCardRow, title: string): boolean {
  const rule = headquartersRules().get(title);
  // A mission is not played: its `affiliation` field prints its icons, "[Fed][NA]", which "[NA] cards" would read.
  if (rule && typeOf(card) !== 'mission') {
    const gained = rule.gains.flatMap((g) => g(card));
    const read = gained.length ? { ...card, icons: `${str(card.icons)}${gained.join('')}` } : card;
    if (rule.cards.some((spec) => specMatches(spec, read))) return true;
  }
  return ownMissionsOf(card, true).some((ref) => titleMatches({ name: title }, ref));
}

/** The granting card of each no-headquarters value with a label, and the value. */
export const grantedNoHeadquartersOptions = (): { title: string; option: NoHeadquartersOption & { label: string } }[] =>
  indexOf('place').flatMap((m) => (m.reportsTo?.label ? [{ title: m.title, option: { ...m.reportsTo, label: m.reportsTo.label } }] : []));

/**
 * Whether `card` may be played under the no-headquarters value `value` (lowercased, as `reportsto:` writes it): the
 * host clause of a card that grants or adds to the value admits it, or the card's own text plays it at the value's
 * mission, or at the same mission as the granting card: Delta Flyer's "While you do not command a headquarters
 * mission, you may play this ship at the same mission as your {U.S.S. Voyager}." The deck that holds the value holds
 * the granting card; the practice table plays the card only where that ship is (`playPlaces/index.ts`). It needs no
 * deck, so the search reads it on `/`.
 */
export const noHeadquartersAdmits = (card: PlaceCardRow, value: string): boolean => {
  if (typeOf(card) === 'mission') return false;
  const granting = indexOf('place').filter((m) => m.reportsTo?.name.toLowerCase() === value);
  const options = granting.map((m) => m.reportsTo!);
  if (options.some((o) => o.cards.some((spec) => specMatches(spec, card)))) return true;
  const own = ownMissionsOf(card, false);
  if (options.some(({ at }) => !!at && own.some((ref) => titleMatches({ name: at }, ref)))) return true;
  const beside = ownSameMissionShipsOf(card);
  return granting.some((m) => beside.some((ref) => titleMatches({ name: m.title }, ref)));
};

/** The headquarters slots a card may be played at by `headquartersAdmits`. */
export const headquartersSlots = (table: PlaceTable, card: PlaceCardRow): number[] =>
  slotsWhere(table, (s) => isHeadquarters(s.mission) && headquartersAdmits(card, titleOf(s.mission)));
