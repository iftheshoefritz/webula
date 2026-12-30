// The card definitions of RoF, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import chiefObrien from './chief-obrien';
import neutralSectorSupportGorkonInitiative from './neutral-sector-support-gorkon-initiative';
import oriasIiiHiddenBase from './orias-iii-hidden-base';
import theKillersAreHere from './the-killers-are-here';
import rileyShepardSmugSaboteur from './riley-shepard-smug-saboteur';
import julianBashirManOfPrinciple from './julian-bashir-man-of-principle';
import williamSmillieCommanderInChief from './william-smillie-commander-in-chief';

export const RoF: CardDefinition[] = [
  chiefObrien,
  neutralSectorSupportGorkonInitiative,
  oriasIiiHiddenBase,
  theKillersAreHere,
  rileyShepardSmugSaboteur,
  julianBashirManOfPrinciple,
  williamSmillieCommanderInChief,
];
