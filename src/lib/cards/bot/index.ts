// The card definitions of BoT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import franticProbe from './frantic-probe';
import strengthInNumbers from './strength-in-numbers';
import rayvaBureaucraticAlly from './rayva-bureaucratic-ally';
import harryKimDiligentEnsign from './harry-kim-diligent-ensign';
import anijEupneicExplorer from './anij-eupneic-explorer';
import untappedInfluence from './untapped-influence';

export const BoT: CardDefinition[] = [
  franticProbe,
  strengthInNumbers,
  rayvaBureaucraticAlly,
  harryKimDiligentEnsign,
  anijEupneicExplorer,
  untappedInfluence,
];
