// The card definitions of SOA, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import winnAdamiUneasyShepherd from './winn-adami-uneasy-shepherd';
import regency1AllianceFlagship from './regency-1-alliance-flagship';
import savarAlienPawn from './savar-alien-pawn';
import darkDissension from './dark-dissension';
import geordiLaForgeResolutePresence from './geordi-la-forge-resolute-presence';
import iKSChontayOnTheHunt from './i-k-s-chontay-on-the-hunt';
import codeOfTheUshaan from './code-of-the-ushaan';
import changeOfVenue from './change-of-venue';
import toskNoblePrey from './tosk-noble-prey';
import defendItAndHope from './defend-it-and-hope';
import stunningReversal from './stunning-reversal';
import fullThrottle from './full-throttle';
import elimGarakColdBloodedMastermind from './elim-garak-cold-blooded-mastermind';
import omnipotentArmament from './omnipotent-armament';

export const SOA: CardDefinition[] = [
  winnAdamiUneasyShepherd,
  regency1AllianceFlagship,
  savarAlienPawn,
  darkDissension,
  geordiLaForgeResolutePresence,
  iKSChontayOnTheHunt,
  codeOfTheUshaan,
  changeOfVenue,
  toskNoblePrey,
  defendItAndHope,
  stunningReversal,
  fullThrottle,
  elimGarakColdBloodedMastermind,
  omnipotentArmament,
];
