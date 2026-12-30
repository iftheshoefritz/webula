import { rowAt } from '../../modifiers/builders';
import { hasIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Fredericks', [
  modifier(
    'While this personnel is aboard your [Pa][TNG] ship, that ship is Range +1.',
    WHILE,
    rowAt('aboard', 'itsShip', { range: ({ target }) => (hasIcon(target, 'pa') && hasIcon(target, 'tng') ? 1 : 0) }),
  ),
]);
