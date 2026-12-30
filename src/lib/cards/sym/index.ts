// The card definitions of Sym, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import uSSOberth from './u-s-s-oberth';
import purificationDrone from './purification-drone';
import levin from './levin';
import ortakin from './ortakin';
import olamu from './olamu';
import rodriguez from './rodriguez';
import theStarsAreMadeOfLatinum from './the-stars-are-made-of-latinum';
import sfreettDeadlyFlower from './sfreett-deadly-flower';

export const Sym: CardDefinition[] = [
  uSSOberth,
  purificationDrone,
  levin,
  ortakin,
  olamu,
  rodriguez,
  theStarsAreMadeOfLatinum,
  sfreettDeadlyFlower,
];
