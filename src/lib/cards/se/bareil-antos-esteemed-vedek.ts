import { rowAt, when } from '../../modifiers/builders';
import { isPersonnel, hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Bareil Antos Esteemed Vedek', [
  // The "facing a dilemma" part is not modelled.
  modifier(
    'Each of your other [Baj] personnel present is Integrity +1 (or +2 while facing a dilemma).',
    ALWAYS,
    rowAt('group', 'group', {
      integrity: when(({ source, target }) => target.id !== source.id && isPersonnel(target) && hasAffiliation(target, 'bajoran'), 1),
    }),
  ),
]);
