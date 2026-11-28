// The card definitions of HaD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, when } from '../modifiers/builders';
import type { ViewCard } from '../tableView';
import { isPersonnel } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustPlayToBakuPlanet } from './modifierAbilities';

const isUnique = (p: ViewCard) => String(p.row?.unique ?? '').toLowerCase() === 'y';

export const HaD: CardDefinition[] = [
  defineCard('Artim Inspirational Child', [
    // Artim, unique, is +1 himself.
    modifier('Each unique personnel present is attributes +1.', ALWAYS, rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && isUnique(target), 1)))),
    mustPlayToBakuPlanet(),
  ]),
  defineCard('Anij Guiding Light', [mustPlayToBakuPlanet()]),
  defineCard('Sojef Pacifistic Luddite', [mustPlayToBakuPlanet()]),
];
