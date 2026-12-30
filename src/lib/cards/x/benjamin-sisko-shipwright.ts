import { rowAt } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Benjamin Sisko Shipwright', [
  modifier(
    'While this personnel is aboard a [Baj] ship, it is Range +1.',
    WHILE,
    rowAt('aboard', 'itsShip', { range: ({ target }) => (hasAffiliation(target, 'bajoran') ? 1 : 0) }),
  ),
]);
