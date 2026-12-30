import { rowAt, attributes, when } from '../../modifiers/builders';
import { isPersonnel, hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Elim Garak Federation Agent', [
  modifier(
    'Your Intelligence personnel present are each attributes +1.',
    ALWAYS,
    rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && hasSkill(target, 'intelligence'), 1))),
  ),
]);
