// The words of the game log that more than one module writes (#3217): `gameLogText.ts` and the log text of each
// instruction kind's game half (`game/instructions/`).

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
