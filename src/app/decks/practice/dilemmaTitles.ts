// The titles a dilemma is named by (#1761): the title of a dilemma card, and the titles a name picker offers. It names
// no card and imports no log, so `orders.ts` and the page both read it.

import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf, rowPrintedCardTitleOf } from '../../../lib/cardTitle';
import type { NameableCardType } from '../../../lib/effectSteps';
import { KEYWORDS } from '../../../lib/missionRequirements';
import type { CardInstance, TableState } from './tableReducer';

/** The title a dilemma is named by and compared on: its name less any version suffix. */
export const dilemmaTitleOf = (card: CardInstance['card'] | undefined): string => (card ? cardTitleOf(cardDisplayName(card)) : '');

/**
 * The titles a dilemma may be named from (#1761): in a bot game, the dilemmas of the bot's pile, every
 * dilemma card on the table; otherwise every dilemma title of `allDilemmas`. Sorted, each once.
 */
export function nameableDilemmaTitles(table: TableState, allDilemmas: ReadonlyArray<CardInstance['card']>): string[] {
  const cards =
    table.opponent === 'bot'
      ? [
          ...table.dilemmaPile,
          ...table.dilemmaStack,
          ...table.dilemmaHand,
          ...table.discard,
          ...table.core.flatMap((c) => [c, ...(c.placedOn ?? [])]),
          ...table.missions.flatMap((m) => [...m.underMission, ...(m.mission?.placedOn ?? [])]),
        ].map((c) => c.card)
      : allDilemmas;
  const titles = new Set(
    cards
      .filter((c) => c?.type === 'dilemma')
      .map(dilemmaTitleOf)
      .filter(Boolean),
  );
  return Array.from(titles).sort((a, b) => a.localeCompare(b));
}

/**
 * The titles a `nameCard` step of the `beneathYourMissions` kind offers (#2920, Two of Two Adaptation Drone): the title
 * of each dilemma beneath one of the player's missions, face up or face down, sorted, each once.
 */
export const dilemmasBeneathMissionsTitles = (table: Pick<TableState, 'missions'>): string[] =>
  Array.from(
    new Set(
      table.missions
        .flatMap((m) => m.underMission)
        .filter((c) => c.card?.type === 'dilemma')
        .map((c) => dilemmaTitleOf(c.card))
        .filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b));

/**
 * The titles a `nameCard` step of the `cardTitle` kind offers (#1789, #2321): in a bot game, unless `types` leaves out
 * dilemmas, the dilemmas of the bot's pile first (`nameableDilemmaTitles`); then the titles of `allCards` of each of
 * `types` in turn, or of every type when `types` is absent, each once, by card title in its printed case: "When you
 * name a card, you do so by card title only, not subtitle." (Glossary › naming cards, p. 18).
 */
export function nameableCardTitles(
  table: TableState,
  allCards: ReadonlyArray<CardInstance['card']>,
  types?: readonly NameableCardType[],
): string[] {
  const titles = (cards: ReadonlyArray<CardInstance['card']>) =>
    Array.from(new Set(cards.map((c) => (c ? rowPrintedCardTitleOf(c) : '')).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  const first = table.opponent === 'bot' && (!types || types.includes('dilemma')) ? nameableDilemmaTitles(table, allCards) : [];
  const rest = types ? types.flatMap((type) => titles(allCards.filter((c) => c?.type === type))) : titles(allCards);
  return Array.from(new Set([...first, ...rest]));
}

/**
 * The regions a `nameCard` step of the `region` kind offers (#2954, Wixiban Old Friend's "name a region"): the name of
 * each "Region: X" keyword of the card data (`KEYWORDS`), in its printed case, sorted.
 */
export const nameableRegions = (): string[] =>
  KEYWORDS.flatMap((k) => {
    const m = /^Region:\s*(.+)$/.exec(k);
    return m ? [m[1].trim()] : [];
  }).sort((a, b) => a.localeCompare(b));

/** What a `cardTitle` picker asks for (#2321): "a card", "a personnel", "a dilemma or an event". */
export const nameableCardWhat = (types?: readonly NameableCardType[]): string =>
  types ? types.map((t) => `${/^[aeiou]/.test(t) ? 'an' : 'a'} ${t}`).join(' or ') : 'a card';
