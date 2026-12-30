// The card definitions of FTB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import ajurTemporalThief from './ajur-temporal-thief';
import boratusTemporalThief from './boratus-temporal-thief';
import kiraNerysDefiantLeader from './kira-nerys-defiant-leader';
import telleMacetsAide from './telle-macets-aide';
import helenNoelEnterprisePsychiatrist from './helen-noel-enterprise-psychiatrist';
import deliveryBoy from './delivery-boy';
import georgePrimminStarfleetSecurity from './george-primmin-starfleet-security';
import maraynasNebulaInversionMystery from './maraynas-nebula-inversion-mystery';
import twoOfTwoAdaptationDrone from './two-of-two-adaptation-drone';
import araktaralSuspiciousSecond from './araktaral-suspicious-second';
import reygaYoungScientist from './reyga-young-scientist';
import klagSecondOfficer from './klag-second-officer';
import neralSeasonedPolitician from './neral-seasoned-politician';

export const FTB: CardDefinition[] = [
  ajurTemporalThief,
  boratusTemporalThief,
  kiraNerysDefiantLeader,
  telleMacetsAide,
  helenNoelEnterprisePsychiatrist,
  deliveryBoy,
  georgePrimminStarfleetSecurity,
  maraynasNebulaInversionMystery,
  twoOfTwoAdaptationDrone,
  araktaralSuspiciousSecond,
  reygaYoungScientist,
  klagSecondOfficer,
  neralSeasonedPolitician,
];
