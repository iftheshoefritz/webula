// The words of the game log that more than one module writes (#3217): `gameLogText.ts` and the log text of each
// instruction kind's game half (`game/instructions/`).

import { changesText } from '../../../lib/attemptAbilities';
import type { AmountQuantity } from '../../../lib/modifiers/model';
import type { RecordCard } from './game/record/entries';

// "Data", "Data and Worf", "Data, Worf and Riker". The unseen cards come last, as "a card" or
// "2 cards".
export function cardsText(cards: RecordCard[]): string {
  const names = cards.filter((c): c is string => c !== null);
  const unseen = cards.length - names.length;
  const parts = [...names, ...(unseen === 1 ? ['a card'] : unseen > 1 ? [`${unseen} cards`] : [])];
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

// "1 card", "2 cards".
export const cardsCountText = (n: number): string => `${n} ${n === 1 ? 'card' : 'cards'}`;

// A `modify` step's change (#2557): "made U.S.S. Defiant Range +2"; with gained skills (#2605, Torture), "made Invented
// Spy gain Biology and Medical from Invented Captive".
export function modifiedText(m: {
  cards: string[];
  changes: Partial<Record<AmountQuantity, number>>;
  skills?: string[];
  from?: string;
  keywords?: string[];
  total?: true;
  granted?: true;
  requirementAttributes?: number;
}): string {
  // Vision of Violence (#2655): "added 6 Strength of Kira Nerys to the total of the combat".
  if (m.total) {
    if (!m.from) return 'added nothing to the total of the combat: no card to pick';
    const added = Object.entries(m.changes).map(([q, n]) => `${n} ${q.charAt(0).toUpperCase()}${q.slice(1)}`);
    return `added ${added.length ? added.join(' and ') : 'nothing'} of ${m.from} to the total of the combat`;
  }
  if (!m.cards.length) return 'changed no card';
  // Chakotay Steadfast Commander (#2954): "reduced each attribute requirement of Moab IV by 4".
  if (m.requirementAttributes)
    return `${m.requirementAttributes < 0 ? 'reduced' : 'raised'} each attribute requirement of ${cardsText(m.cards)} by ${Math.abs(m.requirementAttributes)}`;
  const changes = Object.keys(m.changes).length ? [changesText(m.changes)] : [];
  const skills = m.skills?.length ? [`gain ${cardsText(m.skills)}${m.from ? ` from ${m.from}` : ''}`] : [];
  // T'Les Syrrannite (#2949): "made Invented Vulcan gain Dissident".
  const keywords = m.keywords?.length ? [`gain ${cardsText(m.keywords.map((k) => k.replace(/\b\w/g, (c) => c.toUpperCase())))}`] : [];
  // James T. Kirk Experienced Commander (#2913): "let James T. Kirk exclude personnel from random selections this turn".
  if (m.granted && !changes.length && !skills.length) return `let ${cardsText(m.cards)} exclude personnel from random selections this turn`;
  return `made ${cardsText(m.cards)} ${[...changes, ...skills, ...keywords].join(' and ')}`;
}
