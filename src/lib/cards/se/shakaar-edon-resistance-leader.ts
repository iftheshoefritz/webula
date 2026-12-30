import { rowAt, when } from '../../modifiers/builders';
import { isPersonnel, hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Shakaar Edon Resistance Leader', [
  // The "+2 while in combat" is not modelled yet: the row does not read the `inCombat` span (#2649).
  modifier(
    'Each of your other [Baj] personnel present is Strength +1 (or +2 while in combat).',
    ALWAYS,
    rowAt('group', 'group', {
      strength: when(({ source, target }) => target.id !== source.id && isPersonnel(target) && hasAffiliation(target, 'bajoran'), 1),
    }),
  ),
]);
