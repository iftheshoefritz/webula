// The card definitions of FBtS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import uSSEnterpriseDHumanitarianEnvoy from './u-s-s-enterprise-d-humanitarian-envoy';
import jeanLucPicardCompassionateAdvocate from './jean-luc-picard-compassionate-advocate';
import damarMartyredOutlaw from './damar-martyred-outlaw';
import elimGarakImposingPatriot from './elim-garak-imposing-patriot';
import nialaIntelligenceAsset from './niala-intelligence-asset';
import theEnemyOfMyEnemy from './the-enemy-of-my-enemy';
import odoVigilantStaffer from './odo-vigilant-staffer';
import calHudsonNostalgicRebel from './cal-hudson-nostalgic-rebel';
import martokFounderFalseFlagOfficer from './martok-founder-false-flag-officer';

export const FBtS: CardDefinition[] = [
  uSSEnterpriseDHumanitarianEnvoy,
  jeanLucPicardCompassionateAdvocate,
  damarMartyredOutlaw,
  elimGarakImposingPatriot,
  nialaIntelligenceAsset,
  theEnemyOfMyEnemy,
  odoVigilantStaffer,
  calHudsonNostalgicRebel,
  martokFounderFalseFlagOfficer,
];
