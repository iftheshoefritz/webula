// The card definitions of ID, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import doran from './doran';
import alpha5ApproachTransportCrashSurvivor from './alpha-5-approach-transport-crash-survivor';
import hypospray from './hypospray';

export const ID: CardDefinition[] = [doran, alpha5ApproachTransportCrashSurvivor, hypospray];
