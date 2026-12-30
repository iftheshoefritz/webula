// The card definitions of LD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import quantumDrone from './quantum-drone';
import systemJ25PrematureEncounter from './system-j-25-premature-encounter';
import brioriSectorInvestigateCorrosion from './briori-sector-investigate-corrosion';
import orlitusClusterAstronomicalSurvey from './orlitus-cluster-astronomical-survey';
import kelsidIiEstablishSettlement from './kelsid-ii-establish-settlement';
import harryKimRemorsefulSurvivor from './harry-kim-remorseful-survivor';
import penkUnscrupulousPromoter from './penk-unscrupulous-promoter';
import mitchell from './mitchell';
import mortimerHarrenReclusiveGenius from './mortimer-harren-reclusive-genius';
import talCelesImpreciseAnalyst from './tal-celes-imprecise-analyst';
import williamTelferMisguidedHypochondriac from './william-telfer-misguided-hypochondriac';
import thirstForKnowledge from './thirst-for-knowledge';
import kamok from './kamok';
import karmeth from './karmeth';
import nirok from './nirok';
import isotopeDrone from './isotope-drone';
import coldCalculations from './cold-calculations';
import homewardBound from './homeward-bound';
import forCardassia from './for-cardassia';
import overrun from './overrun';
import riseToTheOccasion from './rise-to-the-occasion';
import elevenOfEighteenAugmentationDrone from './eleven-of-eighteen-augmentation-drone';
import chakotaySteadfastCommander from './chakotay-steadfast-commander';

export const LD: CardDefinition[] = [
  quantumDrone,
  systemJ25PrematureEncounter,
  brioriSectorInvestigateCorrosion,
  orlitusClusterAstronomicalSurvey,
  kelsidIiEstablishSettlement,
  harryKimRemorsefulSurvivor,
  penkUnscrupulousPromoter,
  mitchell,
  mortimerHarrenReclusiveGenius,
  talCelesImpreciseAnalyst,
  williamTelferMisguidedHypochondriac,
  thirstForKnowledge,
  kamok,
  karmeth,
  nirok,
  isotopeDrone,
  coldCalculations,
  homewardBound,
  forCardassia,
  overrun,
  riseToTheOccasion,
  elevenOfEighteenAugmentationDrone,
  chakotaySteadfastCommander,
];
