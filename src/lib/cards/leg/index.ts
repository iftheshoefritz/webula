// The card definitions of Leg, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import uSSCentaurPatrollingShip from './u-s-s-centaur-patrolling-ship';
import tenaktalarVanguardOfTheOccupation from './tenaktalar-vanguard-of-the-occupation';

export const Leg: CardDefinition[] = [uSSCentaurPatrollingShip, tenaktalarVanguardOfTheOccupation];
