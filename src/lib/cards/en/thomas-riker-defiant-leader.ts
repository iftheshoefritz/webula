import { rowAt } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Thomas Riker Defiant Leader', [
  modifier(
    'While this personnel is aboard your [Fed] ship, it is Range +2.',
    WHILE,
    rowAt('aboard', 'itsShip', { range: ({ target }) => (hasAffiliation(target, 'federation') ? 2 : 0) }),
  ),
]);
