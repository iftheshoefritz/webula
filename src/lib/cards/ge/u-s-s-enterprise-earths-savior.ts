import { rowAt, subtractWhen, movesBetween } from '../../modifiers/builders';
import { rowIsNamed } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

export default defineCard("U.S.S. Enterprise Earth's Savior", [
  // The play place is not modelled.
  modifier(
    'When this ship is about to move between Earth and another mission, subtract 1 from the Range required.',
    ABOUT_TO_MOVE,
    rowAt(
      'moveShip',
      'move',
      subtractWhen(
        (m) =>
          movesBetween(
            m,
            (c) => rowIsNamed(c.row, 'earth'),
            () => true,
          ),
        1,
      ),
    ),
  ),
]);
