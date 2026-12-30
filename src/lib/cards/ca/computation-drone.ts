import { rowAt, when } from '../../modifiers/builders';
import { isPersonnel, hasWord } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Computation Drone', [
  modifier(
    'Each of your other Borg present is Cunning +1.',
    ALWAYS,
    rowAt('group', 'group', {
      cunning: when(({ source, target }) => target.id !== source.id && isPersonnel(target) && hasWord(target.row?.species, 'borg'), 1),
    }),
  ),
]);
