// The card definitions of Ge, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import learningCurve from './learning-curve';
import tomParisStarfleetObserver from './tom-paris-starfleet-observer';
import jamesTKirkOriginalThinker from './james-t-kirk-original-thinker';
import uSSEnterpriseEarthsSavior from './u-s-s-enterprise-earths-savior';
import jasad from './jasad';
import queensBorgSphereContingencyVessel from './queens-borg-sphere-contingency-vessel';
import tuvokUndercover from './tuvok-undercover';
import genesisPlanetAnalyzeUnstableWorld from './genesis-planet-analyze-unstable-world';

export const Ge: CardDefinition[] = [
  learningCurve,
  tomParisStarfleetObserver,
  jamesTKirkOriginalThinker,
  uSSEnterpriseEarthsSavior,
  jasad,
  queensBorgSphereContingencyVessel,
  tuvokUndercover,
  genesisPlanetAnalyzeUnstableWorld,
];
