import { rowAt, shipAttributes } from '../../modifiers/builders';
import { rowIsNamed } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Erika Hernandez Comparable Captain', [
  modifier(
    'While this personnel is aboard your {Columbia}, that ship is attributes +2.',
    WHILE,
    rowAt(
      'aboard',
      'itsShip',
      shipAttributes(({ target }) => (rowIsNamed(target.row, 'Columbia') ? 2 : 0)),
    ),
  ),
]);
