// The card definitions of X, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import arctusBaranTreasureSeeker from './arctus-baran-treasure-seeker';
import benjaminSiskoShipwright from './benjamin-sisko-shipwright';
import uSSEnterpriseDExplorer from './u-s-s-enterprise-d-explorer';
import queensBorgCube from './queens-borg-cube';
import borgQueenPerfectionist from './borg-queen-perfectionist';
import gowronSoleLeaderOfTheEmpire from './gowron-sole-leader-of-the-empire';

export const X: CardDefinition[] = [
  arctusBaranTreasureSeeker,
  benjaminSiskoShipwright,
  uSSEnterpriseDExplorer,
  queensBorgCube,
  borgQueenPerfectionist,
  gowronSoleLeaderOfTheEmpire,
];
