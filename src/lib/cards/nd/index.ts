// The card definitions of ND, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import milesObrienIllEquippedStoryteller from './miles-obrien-ill-equipped-storyteller';
import universalTranslator from './universal-translator';
import tr116Rifle from './tr-116-rifle';
import chulakCalculatingKiller from './chulak-calculating-killer';
import ekoor from './ekoor';
import keevan from './keevan';
import onePeerless from './one-peerless';
import agonizer from './agonizer';
import nogDrillInstructor from './nog-drill-instructor';

export const ND: CardDefinition[] = [
  milesObrienIllEquippedStoryteller,
  universalTranslator,
  tr116Rifle,
  chulakCalculatingKiller,
  ekoor,
  keevan,
  onePeerless,
  agonizer,
  nogDrillInstructor,
];
