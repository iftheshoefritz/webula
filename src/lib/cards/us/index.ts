// The card definitions of US, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import toRuleInHell from './to-rule-in-hell';
import cetiAlphaVForgeSettlement from './ceti-alpha-v-forge-settlement';
import rigelXLocateMysteriousContact from './rigel-x-locate-mysterious-contact';
import sobiFeliciumDealer from './sobi-felicium-dealer';
import kati from './kati';
import mcpherson from './mcpherson';
import otto from './otto';
import marlaMcgiversSuperiorWoman from './marla-mcgivers-superior-woman';
import signsOfSentience from './signs-of-sentience';
import wakenSuperiorSleeper from './waken-superior-sleeper';
import ambitiousIntellect from './ambitious-intellect';
import deletedSubroutines from './deleted-subroutines';
import leftWithNoChoice from './left-with-no-choice';
import poolingResources from './pooling-resources';
import joaquinSuperhumanLieutenant from './joaquin-superhuman-lieutenant';
import torgaIvStrainedNegotiations from './torga-iv-strained-negotiations';

export const US: CardDefinition[] = [
  toRuleInHell,
  cetiAlphaVForgeSettlement,
  rigelXLocateMysteriousContact,
  sobiFeliciumDealer,
  kati,
  mcpherson,
  otto,
  marlaMcgiversSuperiorWoman,
  signsOfSentience,
  wakenSuperiorSleeper,
  ambitiousIntellect,
  deletedSubroutines,
  leftWithNoChoice,
  poolingResources,
  joaquinSuperhumanLieutenant,
  torgaIvStrainedNegotiations,
];
