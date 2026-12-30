// The card definitions of QP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import vashDuplicitousDamsel from './vash-duplicitous-damsel';
import christineChapelClandestineVessel from './christine-chapel-clandestine-vessel';
import hostileTakeover from './hostile-takeover';

export const QP: CardDefinition[] = [vashDuplicitousDamsel, christineChapelClandestineVessel, hostileTakeover];
