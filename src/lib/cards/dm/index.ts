// The card definitions of DM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import uSSEnterpriseDFederationFlagship from './u-s-s-enterprise-d-federation-flagship';
import tpolNonBeliever from './tpol-non-believer';
import vedekAssemblyTransport from './vedek-assembly-transport';
import jadziaDaxElder from './jadzia-dax-elder';
import williamTRikerSkilledCommander from './william-t-riker-skilled-commander';

export const DM: CardDefinition[] = [
  uSSEnterpriseDFederationFlagship,
  tpolNonBeliever,
  vedekAssemblyTransport,
  jadziaDaxElder,
  williamTRikerSkilledCommander,
];
