// The fixed opponent dilemma pile of the dilemma bot (#1282): 3 copies of each of 9 Chula dilemmas.

export interface BotDilemma {
  title: string;
  collectorsInfo: string;
  cost: number;
}

// The list lives beside the Chula pile models (#2105).
export { OPPONENT_DILEMMAS } from './pile/titles/chulaOpponentPile';

export const COPIES_OF_EACH = 3;

/** The card data strips the leading zeros of a number in the collector's info and lowercases it. */
export const collectorsKey = (info: string) => info.replace(/(^|[^0-9])0+(\d+)/g, '$1$2').toLowerCase();
