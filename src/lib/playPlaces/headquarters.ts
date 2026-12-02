// The headquarters' play rules (#2106): which cards a headquarters mission lets the player play there. Each rule is
// a `place` ability of the mission's definition (`src/lib/cards/`), its printed "You may play [Kli] cards, [NA]
// cards, and equipment at this mission." read by `atThisMissionCardsOf`; a card's own "You may play this personnel
// at your [HQ] {Mouth of the Wormhole}" is read from its text. The deck builder's `reportsto:` search
// (`reportsToMatches`), the table's play places and the completion effects read this one model.
//
// The definitions import it (Saavik Seeking Possibilities, Olarra Chariot of Light), and it reads the definitions,
// so it reads them only when it is called, never while the modules load (`src/lib/cards/model.ts` says why).

import { indexOf } from '../cards';
import { placeClausesOf, type CardSpec, type PlaceCardRow } from './parse';
import type { PlaceTable } from './index';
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

/** The headquarters titles a card's own text names: "at your [HQ] {Mouth of the Wormhole}". */
const ownHeadquartersOf = (card: PlaceCardRow): string[] =>
  placeClausesOf(str(card.gametext)).flatMap((c) =>
    c.kind === 'own' ? c.places.flatMap((p) => (p.kind === 'atMission' && p.title && p.icons.includes('[hq]') ? [p.title] : [])) : []
  );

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
  return ownHeadquartersOf(card).some((ref) => titleMatches({ name: title }, ref));
}

/** The headquarters slots a card may be played at by `headquartersAdmits`. */
export const headquartersSlots = (table: PlaceTable, card: PlaceCardRow): number[] =>
  slotsWhere(table, (s) => isHeadquarters(s.mission) && headquartersAdmits(card, titleOf(s.mission)));
