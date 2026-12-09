// The titles a dilemma is named by (#1761): the title of a dilemma card, and the titles a name picker offers. It names
// no card and imports no log, so `orders.ts` and the page both read it.

import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf, rowPrintedCardTitleOf } from '../../../lib/cardTitle';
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
  const titles = new Set(cards.filter((c) => c?.type === 'dilemma').map(dilemmaTitleOf).filter(Boolean));
  return Array.from(titles).sort((a, b) => a.localeCompare(b));
}

/**
 * The titles a `nameCard` step of the `dilemmaOrEvent` kind offers (#1789): in a bot game the dilemmas of the bot's
 * pile first (`nameableDilemmaTitles`), then every other dilemma title of `allCards`, then every event title, each
 * once, by card title in its printed case: "When you name a card, you do so by card title only, not subtitle."
 * (Glossary › naming cards, p. 18).
 */
export function nameableCardTitles(table: TableState, allCards: ReadonlyArray<CardInstance['card']>, kind: 'dilemmaOrEvent' | 'personnel' | 'any' = 'dilemmaOrEvent'): string[] {
  const of = (type: string) =>
    Array.from(new Set(allCards.filter((c) => c?.type === type).map((c) => (c ? rowPrintedCardTitleOf(c) : '')).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b)
    );
  // "Name a personnel" (#2150): every personnel title of the card data, whatever the bot holds.
  if (kind === 'personnel') return of('personnel');
  const first = table.opponent === 'bot' ? nameableDilemmaTitles(table, allCards) : [];
  // "Name a card" (#2190, Sensing a Trap): the bot's dilemmas first, then every title of the card data.
  if (kind === 'any') {
    const every = Array.from(new Set(allCards.map((c) => (c ? rowPrintedCardTitleOf(c) : '')).filter(Boolean))).sort((a, b) => a.localeCompare(b));
    return Array.from(new Set([...first, ...every]));
  }
  return Array.from(new Set([...first, ...of('dilemma'), ...of('event')]));
}
