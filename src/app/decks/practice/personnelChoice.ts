// The personnel a card's effect lets the player choose (#1712), Common Purpose's "Stop any number of
// your personnel": every unstopped personnel the player commands, in every away team and every crew, at
// every mission, never the brig. Grouped by place, the away teams in mission order, then the crews in
// mission order and ship-row order, as `attemptMoveDestinations` orders them.

import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf } from '../../../lib/cardTitle';
import { differentAffiliations } from '../../../lib/costModels/model';
import { affiliationOf as keptAffiliationOf, inPlayRowOf } from './keptAffiliation';
import type { CardInstance, TableState } from './tableReducer';

export interface PersonnelCandidate {
  id: string;
  name: string;
  affiliation: string;
  card: CardInstance;
}

export interface PersonnelCandidateGroup {
  key: string;
  label: string;
  // The place alone, for a card's label (#1870): "Moab IV Avert Danger", or "U.S.S. Relativity Federation
  // Timeship at Bilana System Evaluate Soliton Wave". The card data names a card with its subtitle, so the
  // label keeps it; `cardTitleOf` drops a version suffix such as "(BP)".
  place?: string;
  cards: PersonnelCandidate[];
}

const candidatesOf = (cards: CardInstance[], stopped = false): PersonnelCandidate[] =>
  cards.flatMap((c) =>
    c.card?.type === 'personnel' && !!c.stopped === stopped
      ? [{ id: c.id, name: cardDisplayName(c.card), affiliation: String(inPlayRowOf(c).affiliation ?? '').trim(), card: c }]
      : [],
  );

// The unstopped personnel of the away teams and the crews, never the brig. These Are The Voyages ("the cost of one
// of your personnel") and Second Edition ("a copy of a personnel you command") list only these too (#1942):
// Rulebook v4, Glossary › "stopped", p. 20, "You cannot use the game text, attributes, icons, or any other
// characteristic of any of your personnel or ships that are stopped." A cost and a title are characteristics.
// With `stopped`, the stopped personnel instead, in the same groups: the candidates of an unstop (#2020), "unstop up
// to two stopped Bajoran Resistance personnel present".
export function personnelCandidateGroups(table: TableState, stopped = false): PersonnelCandidateGroup[] {
  const groups: PersonnelCandidateGroup[] = [];
  table.missions.forEach((slot, missionIndex) => {
    const cards = candidatesOf(slot.awayTeam, stopped);
    if (cards.length) {
      const mission = slot.mission ? cardDisplayName(slot.mission.card) : `mission ${missionIndex + 1}`;
      groups.push({ key: `awayTeam-${missionIndex}`, label: `Away team at ${mission}`, place: cardTitleOf(mission), cards });
    }
  });
  table.missions.forEach((slot, missionIndex) => {
    const mission = slot.mission ? cardDisplayName(slot.mission.card) : `mission ${missionIndex + 1}`;
    for (const ship of slot.ships) {
      const cards = candidatesOf(ship.crew ?? [], stopped);
      if (cards.length) {
        const shipName = cardDisplayName(ship.card);
        groups.push({
          key: `crew-${ship.id}`,
          label: `Crew of ${shipName} at ${mission}`,
          place: `${cardTitleOf(shipName)} at ${cardTitleOf(mission)}`,
          cards,
        });
      }
    }
  });
  return groups;
}

// The unstopped personnel present with the card `sourceId` (#2916): the one away team or crew of `personnelCandidateGroups`
// that holds it, the source among them. None when the source is in no away team or crew, or is stopped.
export const presentPersonnelGroups = (table: TableState, sourceId: string | undefined): PersonnelCandidateGroup[] =>
  personnelCandidateGroups(table).filter((g) => g.cards.some((c) => c.id === sourceId));

// The copy in the draw deck of the personnel `personnelId` (#1746, Second Edition): the top-most card of the
// same title (`cardTitleOf`), when the personnel is an unstopped one the player commands, never the brig. A
// stopped one's title is a characteristic it cannot use (#1942, Glossary › "stopped", p. 20, "You cannot use the
// game text, attributes, icons, or any other characteristic of any of your personnel or ships that are stopped").
// Null otherwise. The reducer and the panel both ask it, so they never disagree.
export function downloadCopyOf(table: TableState, personnelId: string): CardInstance | null {
  const personnel = personnelCandidateGroups(table)
    .flatMap((g) => g.cards)
    .find((c) => c.id === personnelId);
  if (!personnel) return null;
  const title = cardTitleOf(cardDisplayName(personnel.card.card)).toLowerCase();
  return table.drawDeck.find((c) => c.card && cardTitleOf(cardDisplayName(c.card)).toLowerCase() === title) ?? null;
}

// The chosen personnel that are still candidates, in `ids` order, so a stale or stopped id is dropped.
export function chosenPersonnel(table: TableState, ids: string[]): PersonnelCandidate[] {
  const byId = new Map(personnelCandidateGroups(table).flatMap((g) => g.cards.map((c) => [c.id, c] as const)));
  return [...new Set(ids)].flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
}

// The counters the chosen personnel add: their different affiliations.
export const personnelChoiceDelta = (chosen: PersonnelCandidate[]): number => differentAffiliations(chosen.map((c) => c.affiliation));

// "3 personnel, 2 affiliations: +2".
export function personnelChoiceSummary(chosen: PersonnelCandidate[]): string {
  const n = personnelChoiceDelta(chosen);
  return `${chosen.length} personnel, ${n} ${n === 1 ? 'affiliation' : 'affiliations'}: +${n}`;
}

// Whether `c` is a personnel of `affiliation` (lowercased), by inclusion, so a card of several affiliations counts
// for each. A card in play reads its kept affiliation (#2025).
const personnelOf = (c: CardInstance, affiliation: string): boolean =>
  c.card?.type === 'personnel' && keptAffiliationOf(c).includes(affiliation);

/** Whether the card `c` is a personnel of `affiliation`, lowercased, by its kept affiliation (#2921). */
export const isPersonnelOf = (c: CardInstance, affiliation: string): boolean => personnelOf(c, affiliation);

// The personnel of `affiliation` the player commands at a mission other than the attempted one (#2921, Akorem Laan
// Misguided Mystic's "your [Baj] personnel at another mission"), unstopped, in the away teams and the crews there, by
// place. None with no attempt.
export function personnelAtAnotherMissionOf(table: TableState, affiliation: string): PersonnelCandidateGroup[] {
  const attempted = table.attempt?.missionIndex;
  if (attempted === undefined) return [];
  const slotOf = (key: string): number =>
    key.startsWith('crew-')
      ? table.missions.findIndex((m) => m.ships.some((s) => s.id === key.slice('crew-'.length)))
      : Number(key.slice('awayTeam-'.length));
  return personnelCandidateGroups(table)
    .filter((g) => slotOf(g.key) !== attempted)
    .map((g) => ({ ...g, cards: g.cards.filter((c) => personnelOf(c.card, affiliation)) }))
    .filter((g) => g.cards.length > 0);
}

export interface ExchangeCandidates {
  hand: CardInstance[];
  groups: PersonnelCandidateGroup[];
}

// Whether the personnel `hand` of the hand may take the place of `onTable` (#1826): with a fixed `affiliation`
// any two of its candidates; with none, two personnel of the same affiliation (The Crossing).
export const exchangeMatches = (hand: CardInstance, onTable: CardInstance, affiliation?: string): boolean =>
  affiliation !== undefined || (keptAffiliationOf(hand) !== '' && keptAffiliationOf(hand) === keptAffiliationOf(onTable));

// The two sides of an exchange: for Vidiian Organ Bank (#1765) the personnel of `affiliation` in the hand, and
// those the player commands, unstopped (a stopped personnel cannot be replaced), never the brig, by place. With
// no `affiliation` (The Crossing, #1826) each side keeps the personnel that share an affiliation with one of the
// other side. The reducer and the panel both ask it, so they never disagree.
export function exchangeCandidatesOf(table: TableState, affiliation?: string): ExchangeCandidates {
  if (affiliation !== undefined) {
    return {
      hand: table.hand.filter((c) => personnelOf(c, affiliation)),
      groups: personnelCandidateGroups(table)
        .map((g) => ({ ...g, cards: g.cards.filter((c) => personnelOf(c.card, affiliation)) }))
        .filter((g) => g.cards.length > 0),
    };
  }
  const handPersonnel = table.hand.filter((c) => c.card.type === 'personnel');
  const groups = personnelCandidateGroups(table)
    .map((g) => ({ ...g, cards: g.cards.filter((c) => handPersonnel.some((h) => exchangeMatches(h, c.card))) }))
    .filter((g) => g.cards.length > 0);
  return {
    hand: handPersonnel.filter((h) => groups.some((g) => g.cards.some((c) => exchangeMatches(h, c.card)))),
    groups,
  };
}
