// The card definitions of CM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import norcadiaPrimeShoreLeave from './norcadia-prime-shore-leave';
import mouthOfTheWormholeFormLaborUnion from './mouth-of-the-wormhole-form-labor-union';
import wadiHomeworldDominateGamingChampionship from './wadi-homeworld-dominate-gaming-championship';
import argrathaRehabilitateConvict from './argratha-rehabilitate-convict';
import nimbusIiiStaffBackwaterEmbassy from './nimbus-iii-staff-backwater-embassy';
import hogan from './hogan';

export const CM: CardDefinition[] = [
  norcadiaPrimeShoreLeave,
  mouthOfTheWormholeFormLaborUnion,
  wadiHomeworldDominateGamingChampionship,
  argrathaRehabilitateConvict,
  nimbusIiiStaffBackwaterEmbassy,
  hogan,
];
