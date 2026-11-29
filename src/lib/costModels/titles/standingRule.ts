import { firstThisTurn } from '../../tableView';
import { CostPlay } from '../model';

// The helpers of the cost models of the standing rules (#1703): cards of the core whose text prices the play of another card while they
// stand there. The facts are the table before the move, so the card being played never prices itself.
// Each copy in the core has its effect. "The first … each turn" reads the cards played earlier this turn
// (`CostFacts.plays`), whether or not the rule was in the core then, and whatever they cost.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

export const isUniquePersonnel = (play: Pick<CostPlay, 'type' | 'unique'>): boolean => play.type === 'personnel' && !!play.unique;

export const isNonTngPersonnel = (play: Pick<CostPlay, 'type' | 'icons'>): boolean =>
  play.type === 'personnel' && !(play.icons ?? []).includes('[tng]');

export const times = (n: number): string => (n > 1 ? ` (${n} copies)` : '');

export const firstUniquePersonnel = firstThisTurn(isUniquePersonnel, 'unique personnel');
export const firstNonTngPersonnel = firstThisTurn(isNonTngPersonnel, 'non-[TNG] personnel');
