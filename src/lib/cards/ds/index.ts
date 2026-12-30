// The card definitions of DS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import empokNorDeadlySalvage from './empok-nor-deadly-salvage';
import charlesTuckerIiiHorseTrader from './charles-tucker-iii-horse-trader';
import jadziaDaxConversantVeteran from './jadzia-dax-conversant-veteran';

export const DS: CardDefinition[] = [empokNorDeadlySalvage, charlesTuckerIiiHorseTrader, jadziaDaxConversantVeteran];
