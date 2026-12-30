// The card definitions of SL, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import markJamesonSeniorMissionSpecialist from './mark-jameson-senior-mission-specialist';
import secondBreakfast from './second-breakfast';
import williamTRikerStirringConfidant from './william-t-riker-stirring-confidant';
import neelixCulinaryUsurper from './neelix-culinary-usurper';
import sonakRecommendedScienceOfficer from './sonak-recommended-science-officer';
import kagaMelodiousEpicure from './kaga-melodious-epicure';
import spockFlirtingWithDanger from './spock-flirting-with-danger';
import benjaminSiskoMasterChef from './benjamin-sisko-master-chef';
import cyberDrone from './cyber-drone';
import dataLaughing from './data-laughing';
import williamGardner from './william-gardner';
import maroukPlacingOrders from './marouk-placing-orders';

export const SL: CardDefinition[] = [
  markJamesonSeniorMissionSpecialist,
  secondBreakfast,
  williamTRikerStirringConfidant,
  neelixCulinaryUsurper,
  sonakRecommendedScienceOfficer,
  kagaMelodiousEpicure,
  spockFlirtingWithDanger,
  benjaminSiskoMasterChef,
  cyberDrone,
  dataLaughing,
  williamGardner,
  maroukPlacingOrders,
];
