// The card definitions of CC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import yassimVocalMartyr from './yassim-vocal-martyr';
import scoutDrone from './scout-drone';
import sevenOfNineIdealCandidate from './seven-of-nine-ideal-candidate';
import areYouBrainDead from './are-you-brain-dead';
import quickTrip from './quick-trip';
import simSacrificialLamb from './sim-sacrificial-lamb';
import obol from './obol';
import quarkMiddleman from './quark-middleman';

export const CC: CardDefinition[] = [
  yassimVocalMartyr,
  scoutDrone,
  sevenOfNineIdealCandidate,
  areYouBrainDead,
  quickTrip,
  simSacrificialLamb,
  obol,
  quarkMiddleman,
];
