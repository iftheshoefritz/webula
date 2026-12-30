import { rowAt, attributes, when } from '../../modifiers/builders';
import type { ViewCard } from '../../tableView';
import { isPersonnel } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS, mustPlayToBakuPlanet } from '../modifierAbilities';
import { removedUnlessOnBakuPlanet } from './shared';

const isUnique = (p: ViewCard) => String(p.row?.unique ?? '').toLowerCase() === 'y';

export default defineCard('Artim Inspirational Child', [
  // Artim, unique, is +1 himself.
  modifier(
    'Each unique personnel present is attributes +1.',
    ALWAYS,
    rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && isUnique(target), 1))),
  ),
  mustPlayToBakuPlanet(),
  removedUnlessOnBakuPlanet('him'),
]);
