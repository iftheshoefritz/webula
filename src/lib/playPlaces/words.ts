// The words of the play-place model (#1855): the card and table tests that `index.ts` and the place abilities of the
// card definitions (`src/lib/cards/`) both read. A leaf: it never imports `index.ts` or `../cards`, so a definition
// file can import it without a cycle (`src/lib/cards/model.ts` says why).

import { cardTitleOf } from '../cardTitle';
import { hqRowOf, reportsToMatches } from '../hqPlayability';
import type { PlaceCardRow } from './parse';
import type { PlaceTable, PlaceSlot } from './index';

export const str = (v: unknown): string => String(v ?? '').toLowerCase();
export const typeOf = (card: PlaceCardRow): string => str(card.type);
export const titleOf = (card: PlaceCardRow | null): string => (card ? cardTitleOf(str(card.name)) : '');

/**
 * Whether a card's title is the persona a brace reference names: `{Earth}` is "Earth Cradle of the
 * Federation", `{Enterprise}` is "Enterprise Damaged Starship" and not "U.S.S. Enterprise …", the rule of
 * `downloadTakes`.
 */
export function titleMatches(card: PlaceCardRow | null, reference: string): boolean {
  const title = titleOf(card);
  const ref = reference.toLowerCase().trim();
  return !!title && (title === ref || title.startsWith(`${ref} `));
}

/** The affiliation an affiliation icon stands for. Every other icon is read from the `icons` field. */
const AFFILIATION_ICONS: Record<string, string> = {
  '[baj]': 'bajoran',
  '[bor]': 'borg',
  '[car]': 'cardassian',
  '[dom]': 'dominion',
  '[fed]': 'federation',
  '[fer]': 'ferengi',
  '[kli]': 'klingon',
  '[klg]': 'klingon',
  '[na]': 'non-aligned',
  '[non]': 'non-aligned',
  '[rom]': 'romulan',
  '[sf]': 'starfleet',
  '[vid]': 'vidiian',
  '[xin]': 'xindi',
};

/** A mission's quadrant icon and the letter of its `quadrant` field. */
const QUADRANT_ICONS: Record<string, string> = { '[aq]': 'a', '[dq]': 'd', '[gq]': 'g', '[mq]': 'm' };

/** Whether a card carries an icon: an affiliation, a quadrant, a headquarters, or one of its `icons`. */
export function hasIcon(card: PlaceCardRow | null, icon: string): boolean {
  if (!card) return false;
  const i = icon.toLowerCase();
  if (i === '[hq]' || i === '[h]') return str(card.missiontype ?? card.mission) === 'h';
  if (QUADRANT_ICONS[i]) return str(card.quadrant) === QUADRANT_ICONS[i];
  // A mission prints its affiliation icons in the `affiliation` field: "[Fed][NA]".
  if (str(card.icons).includes(i) || str(card.affiliation).includes(i)) return true;
  const affiliation = AFFILIATION_ICONS[i];
  return !!affiliation && str(card.affiliation).includes(affiliation);
}

export const isHeadquarters = (mission: PlaceCardRow | null): boolean => !!mission && str(mission.missiontype ?? mission.mission) === 'h';

export const isPersonnel = (card: PlaceCardRow) => typeOf(card) === 'personnel';

export const slotsWhere = (table: PlaceTable, test: (slot: PlaceSlot) => boolean): number[] =>
  table.slots.flatMap((slot, i) => (test(slot) ? [i] : []));

/** The headquarters slots a card may be played at by `reportsToMatches`. */
export const headquartersSlots = (table: PlaceTable, card: PlaceCardRow): number[] => {
  const row = hqRowOf(card);
  return slotsWhere(table, (s) => isHeadquarters(s.mission) && reportsToMatches(row, titleOf(s.mission)));
};
