// The card definitions of ZH, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import deltaPavonisSecureExpansion from './delta-pavonis-secure-expansion';
import nineOfSeventeenMultiplexorDrone from './nine-of-seventeen-multiplexor-drone';
import heler from './heler';
import soltokIvTransportMedicalSupplies from './soltok-iv-transport-medical-supplies';
import particle010 from './particle-010';
import pavelAChekovExperiencedAdept from './pavel-a-chekov-experienced-adept';
import scimitarRemanWarbird from './scimitar-reman-warbird';
import vendetta from './vendetta';
import theBigPicture from './the-big-picture';
import okalaAhnloUnsungHero from './okala-ahnlo-unsung-hero';

export const ZH: CardDefinition[] = [
  deltaPavonisSecureExpansion,
  nineOfSeventeenMultiplexorDrone,
  heler,
  soltokIvTransportMedicalSupplies,
  particle010,
  pavelAChekovExperiencedAdept,
  scimitarRemanWarbird,
  vendetta,
  theBigPicture,
  okalaAhnloUnsungHero,
];
