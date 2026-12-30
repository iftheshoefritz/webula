import { rowAt, attributes, when, hasTrait } from '../../modifiers/builders';
import { isPersonnel } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard("Chief O'Brien", [
  modifier(
    'Each of your Assassins present is attributes +1.',
    ALWAYS,
    rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && hasTrait(target, 'assassin'), 1))),
  ),
]);
