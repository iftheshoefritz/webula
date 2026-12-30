// The card definitions of SM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import nimbusIiiHostageCrisis from './nimbus-iii-hostage-crisis';
import borethPlaceOfQuestions from './boreth-place-of-questions';
import klaaDauntlessHunter from './klaa-dauntless-hunter';
import vekmaImpartialAppraiser from './vekma-impartial-appraiser';
import allianceGalor from './alliance-galor';
import errol from './errol';
import bajorTerokNor from './bajor-terok-nor';
import kortarSlayerOfGods from './kortar-slayer-of-gods';
import julianBashirVisitingColleague from './julian-bashir-visiting-colleague';
import krad from './krad';

export const SM: CardDefinition[] = [
  nimbusIiiHostageCrisis,
  borethPlaceOfQuestions,
  klaaDauntlessHunter,
  vekmaImpartialAppraiser,
  allianceGalor,
  errol,
  bajorTerokNor,
  kortarSlayerOfGods,
  julianBashirVisitingColleague,
  krad,
];
