// The card definitions of FotE, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import lwaxanaTroiPsychicTutor from './lwaxana-troi-psychic-tutor';
import martinez from './martinez';
import garvey from './garvey';
import newLife from './new-life';
import romulusPatientStronghold from './romulus-patient-stronghold';
import varel from './varel';
import miracleWorking from './miracle-working';
import relativeDimensions from './relative-dimensions';

export const FotE: CardDefinition[] = [
  lwaxanaTroiPsychicTutor,
  martinez,
  garvey,
  newLife,
  romulusPatientStronghold,
  varel,
  miracleWorking,
  relativeDimensions,
];
