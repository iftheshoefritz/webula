// The card definitions of WPAD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import momentOfTriumph from './moment-of-triumph';

export const WPAD: CardDefinition[] = [momentOfTriumph];
