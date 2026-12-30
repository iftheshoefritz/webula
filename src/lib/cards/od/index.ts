// The card definitions of OD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import thinkTankShipIvoryTower from './think-tank-ship-ivory-tower';
import bassenRiftInterdictGenocidalPraetor from './bassen-rift-interdict-genocidal-praetor';
import northwestPassageResistExtradimensionalInvasion from './northwest-passage-resist-extradimensional-invasion';
import parliamentAttendDiplomaticConference from './parliament-attend-diplomatic-conference';
import bevvoxAncientIntellect from './bevvox-ancient-intellect';
import kurrosBrilliantTactician from './kurros-brilliant-tactician';
import sullinGiftedResearcher from './sullin-gifted-researcher';
import fennimIncisivePhysician from './fennim-incisive-physician';
import theArtificialIntelligenceSoulOfAnArtist from './the-artificial-intelligence-soul-of-an-artist';

export const OD: CardDefinition[] = [
  thinkTankShipIvoryTower,
  bassenRiftInterdictGenocidalPraetor,
  northwestPassageResistExtradimensionalInvasion,
  parliamentAttendDiplomaticConference,
  bevvoxAncientIntellect,
  kurrosBrilliantTactician,
  sullinGiftedResearcher,
  fennimIncisivePhysician,
  theArtificialIntelligenceSoulOfAnArtist,
];
