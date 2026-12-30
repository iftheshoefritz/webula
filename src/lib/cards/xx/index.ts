// The card definitions of XX, by the set of each card's first row in `public/cards_with_processed_columns.txt`.
// One file per card, named by `cardSlugOf` (`../slug.ts`) of its title. The order of this list is the order the registries read (#2265).

import type { CardDefinition } from '../model';
import sarinCharmer from './sarin-charmer';
import secondEdition from './second-edition';
import henryArcherTrailblazingEngineer from './henry-archer-trailblazing-engineer';
import shroudedInLight from './shrouded-in-light';
import sitoJaxaUndercoverTerrorist from './sito-jaxa-undercover-terrorist';

export const XX: CardDefinition[] = [
  sarinCharmer,
  secondEdition,
  henryArcherTrailblazingEngineer,
  shroudedInLight,
  sitoJaxaUndercoverTerrorist,
];
