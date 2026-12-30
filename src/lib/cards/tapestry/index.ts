// The card definitions of Tapestry, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import beverlyCrusherEncouragingCommander from './beverly-crusher-encouraging-commander';
import toralArrogantChild from './toral-arrogant-child';
import dataProudFather from './data-proud-father';
import locutusAlmostHuman from './locutus-almost-human';
import milesObrienConnOfficer from './miles-obrien-conn-officer';

export const Tapestry: CardDefinition[] = [
  beverlyCrusherEncouragingCommander,
  toralArrogantChild,
  dataProudFather,
  locutusAlmostHuman,
  milesObrienConnOfficer,
];
