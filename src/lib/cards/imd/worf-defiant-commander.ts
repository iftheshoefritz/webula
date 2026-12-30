import { rowAt, attributes, when } from '../../modifiers/builders';
import { isPersonnel, printedOf } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Worf Defiant Commander', [
  // Worf, cost 4, is +1 himself.
  modifier(
    'Each of your personnel present who has a cost of 4 or more is attributes +1.',
    ALWAYS,
    rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && printedOf(target, 'cost') >= 4, 1))),
  ),
]);
