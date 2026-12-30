// The card definitions of AoY, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import barBrawl from './bar-brawl';
import gatewayFleeInTerror from './gateway-flee-in-terror';
import gonik from './gonik';
import janeTaylor from './jane-taylor';
import woteln from './woteln';

export const AoY: CardDefinition[] = [barBrawl, gatewayFleeInTerror, gonik, janeTaylor, woteln];
