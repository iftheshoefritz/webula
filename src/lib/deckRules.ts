// The rules of a deck that a card's text sets (#3098), read by the deck builder. "You cannot command another
// headquarters mission" (Unicomplex Root of the Hive Mind, Vidiia Locus of Infection, …): the rulebook lets a deck hold
// more than one headquarters, "5 different missions, (including at least 2 non-headquarters missions)" (Building a
// Deck, p. 13), so the limit is the card's own. A rule is a `deck` ability of its card definition in `src/lib/cards/`
// (`noOtherHeadquartersRule`), named by the whole title of its card. The deck builder warns and blocks nothing.
//
// Founders' Homeworld's "while you do not command another headquarters mission" is a condition of the game, not a
// rule of the deck, and has no row.

import { indexOf } from './cards';
import { cardTitleOf } from './cardTitle';
import { isHeadquarters, titleMatches } from './playPlaces/words';

/**
 * "You cannot command another headquarters mission or {Terrasphere 8}.": no headquarters mission of another card title
 * in the mission pile, and no mission of the titles `nor`, the clause's `{…}` references.
 */
export interface DeckRuleRow {
  title: string;
  text: string;
  noOtherHeadquarters: true;
  nor: string[];
}

export const DECK_RULE_ROWS: DeckRuleRow[] = [...indexOf('deck')];

const RULES = new Map(DECK_RULE_ROWS.map((r) => [r.title.toLowerCase(), r]));

/** A mission of the pile that carries a rule, and the missions of the pile that break it, in their printed titles. */
export interface BrokenDeckRule {
  mission: string;
  text: string;
  breakers: string[];
}

/** The rules that the missions of a mission pile break, one per rule mission, in pile order. */
// The whole title of a mission row less its version suffix, in its printed case: "Unicomplex Root of the Hive Mind" for
// each printing. The card title alone, "Bajor", would make Bajor Blessed of the Prophets the same card as Bajor Terok Nor.
const wholeTitleOf = (mission: any): string => cardTitleOf(String(mission?.originalName ?? mission?.name ?? ''));

export function brokenDeckRules(missions: readonly any[]): BrokenDeckRule[] {
  const broken: BrokenDeckRule[] = [];
  const seen = new Set<string>();
  for (const mission of missions) {
    const own = wholeTitleOf(mission);
    const rule = RULES.get(own.toLowerCase());
    if (!rule || seen.has(rule.title)) continue;
    seen.add(rule.title);
    const breakers = [
      ...new Set(
        missions
          .filter((m) => wholeTitleOf(m).toLowerCase() !== own.toLowerCase())
          .filter((m) => isHeadquarters(m) || rule.nor.some((t) => titleMatches(m, t)))
          .map(wholeTitleOf),
      ),
    ];
    if (breakers.length) broken.push({ mission: own, text: rule.text, breakers });
  }
  return broken;
}
