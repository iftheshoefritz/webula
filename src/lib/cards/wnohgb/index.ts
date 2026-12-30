// The card definitions of WNOHGB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import worfHonorableExplorer from './worf-honorable-explorer';
import mitenaHaroPlantedObserver from './mitena-haro-planted-observer';
import latara from './latara';
import weyounFaithfulServant from './weyoun-faithful-servant';
import theDoctorShmullus from './the-doctor-shmullus';
import nanuAri from './nanu-ari';
import vulcanMindmeld from './vulcan-mindmeld';
import longDistanceAssistance from './long-distance-assistance';
import milesObrienFriendlyRepairman from './miles-obrien-friendly-repairman';
import jadziaDaxExhilaratedExplorer from './jadzia-dax-exhilarated-explorer';
import sotoKlingon from './soto-klingon';
import orumAwokenFromTheNightmare from './orum-awoken-from-the-nightmare';

export const WNOHGB: CardDefinition[] = [
  worfHonorableExplorer,
  mitenaHaroPlantedObserver,
  latara,
  weyounFaithfulServant,
  theDoctorShmullus,
  nanuAri,
  vulcanMindmeld,
  longDistanceAssistance,
  milesObrienFriendlyRepairman,
  jadziaDaxExhilaratedExplorer,
  sotoKlingon,
  orumAwokenFromTheNightmare,
];
