// The card definitions of 50, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import bakuPlanetSafeguardCivilization from './baku-planet-safeguard-civilization';
import seskaPragmaticAgent from './seska-pragmatic-agent';
import christopherPikeBoldCommander from './christopher-pike-bold-commander';
import uSSEnterpriseAOliveBranch from './u-s-s-enterprise-a-olive-branch';
import lingeringGrief from './lingering-grief';
import essentialRegrets from './essential-regrets';
import shranExchangeOfficer from './shran-exchange-officer';

export const SET_50: CardDefinition[] = [
  bakuPlanetSafeguardCivilization,
  seskaPragmaticAgent,
  christopherPikeBoldCommander,
  uSSEnterpriseAOliveBranch,
  lingeringGrief,
  essentialRegrets,
  shranExchangeOfficer,
];
