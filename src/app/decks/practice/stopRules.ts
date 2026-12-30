// The rules of the Stop, Unstop, Stop all and Unstop all buttons (#681, #995, #1560), shared by a card list panel
// and the carousel (`CardActions.tsx`) and the row of the attempting personnel in the attempt layout (#1165,
// `AttemptPersonnelRow.tsx`), so each shows the same button and dispatch the same `setStopped`.
import type { CardInstance } from './tableReducer';

export interface StopButtons {
  // The selected personnel of the cards. Stop or Unstop shows while there is one.
  selectedPersonnel: CardInstance[];
  // Every selected personnel is stopped already: the button reads Unstop.
  allSelectedStopped: boolean;
  // The personnel Stop all stops.
  unstoppedPersonnel: CardInstance[];
  // The personnel Unstop all unstops.
  stoppedPersonnel: CardInstance[];
  // The cards hold a personnel and every one is stopped: Stop all reads Unstop all (#1560).
  allPersonnelStopped: boolean;
}

export function stopButtons(cards: CardInstance[], selectedIds: string[]): StopButtons {
  const selectedPersonnel = cards.filter((instance) => selectedIds.includes(instance.id) && instance.card.type === 'personnel');
  const personnel = cards.filter((instance) => instance.card.type === 'personnel');
  const unstoppedPersonnel = personnel.filter((instance) => !instance.stopped);
  return {
    selectedPersonnel,
    allSelectedStopped: selectedPersonnel.length > 0 && selectedPersonnel.every((instance) => instance.stopped),
    unstoppedPersonnel,
    stoppedPersonnel: personnel.filter((instance) => instance.stopped),
    allPersonnelStopped: personnel.length > 0 && unstoppedPersonnel.length === 0,
  };
}

// Select all (#1781), shared the same way: the crew panel, the away team panel and the attempting row
// select every card they list, the equipment too, in place of the selection. Once every card is
// selected the button reads Select none and clears the whole selection.
export interface SelectAllButton {
  allSelected: boolean;
  // The selection a tap leaves.
  nextSelection: string[];
}

export function selectAllButton(cards: CardInstance[], selectedIds: string[]): SelectAllButton {
  const allSelected = cards.length > 0 && cards.every((instance) => selectedIds.includes(instance.id));
  return { allSelected, nextSelection: allSelected ? [] : cards.map((instance) => instance.id) };
}

// Select at random (#3118), of the crew and the away team in either view (`CardActions.tsx`, #3132): a dilemma's "randomly select" by hand. "When a
// card is to be chosen by random selection, shuffle together all eligible cards … and let your opponent indicate a single
// card, at random, from this group" (Rulebook v4, Glossary › selections, p. 19). A stopped personnel does not face the
// dilemma, so it is not eligible. A tap adds one personnel to the selection, so "randomly select two" is two taps.
// `rand` is the page's, never a reducer's: the selection is not part of the game record.
export function randomlySelectable(cards: CardInstance[], selectedIds: string[]): CardInstance[] {
  return stopButtons(cards, selectedIds).unstoppedPersonnel.filter((instance) => !selectedIds.includes(instance.id));
}

export function randomSelection(cards: CardInstance[], selectedIds: string[], rand: () => number = Math.random): string | null {
  const eligible = randomlySelectable(cards, selectedIds);
  return eligible[Math.floor(rand() * eligible.length)]?.id ?? null;
}
