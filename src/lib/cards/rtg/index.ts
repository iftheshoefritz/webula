// The card definitions of RtG, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import orbOfTime from './orb-of-time';
import accession from './accession';
import leapOfFaith from './leap-of-faith';
import kreetassaPerformIntricateRitual from './kreetassa-perform-intricate-ritual';
import starbase718InvestigateCryosatellite from './starbase-718-investigate-cryosatellite';
import typeIiiGalor from './type-iii-galor';
import nilzBarisAgriculturalUndersecretary from './nilz-baris-agricultural-undersecretary';
import gollek from './gollek';
import selfReplicatingRoadblock from './self-replicating-roadblock';
import paxtonReeseStellarCartographer from './paxton-reese-stellar-cartographer';
import bajorBlessedOfTheProphets from './bajor-blessed-of-the-prophets';
import paradaIiExposeSecurityThreat from './parada-ii-expose-security-threat';
import theWarriorsAnthem from './the-warriors-anthem';
import orbOfContemplation from './orb-of-contemplation';
import orbOfProphecyAndChange from './orb-of-prophecy-and-change';
import julianBashirNostalgicDoctor from './julian-bashir-nostalgic-doctor';
import tajor from './tajor';
import shaKaReeQuestForInfiniteKnowledge from './sha-ka-ree-quest-for-infinite-knowledge';

export const RtG: CardDefinition[] = [
  orbOfTime,
  accession,
  leapOfFaith,
  kreetassaPerformIntricateRitual,
  starbase718InvestigateCryosatellite,
  typeIiiGalor,
  nilzBarisAgriculturalUndersecretary,
  gollek,
  selfReplicatingRoadblock,
  paxtonReeseStellarCartographer,
  bajorBlessedOfTheProphets,
  paradaIiExposeSecurityThreat,
  theWarriorsAnthem,
  orbOfContemplation,
  orbOfProphecyAndChange,
  julianBashirNostalgicDoctor,
  tajor,
  shaKaReeQuestForInfiniteKnowledge,
];
