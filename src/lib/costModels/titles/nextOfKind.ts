import { CostPlay } from '../model';

// The helpers of the cost models of the personnel whose play makes the next card of a kind played this turn cheaper (#1699), as Sarish
// Rez does (#1656). Each test reads only the next play.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

export const personnelWith = (play: CostPlay, ...icons: string[]): boolean =>
  play.type === 'personnel' && icons.every((icon) => !!play.icons?.includes(icon));
