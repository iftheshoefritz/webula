import { rowAt, subtractWhen, movesBetween, inRegion } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

export default defineCard('Xhosa', [
  modifier(
    'When this ship is about to move between a {Region: Badlands} mission and a non-Region: Badlands mission, subtract 1 from the Range required.',
    ABOUT_TO_MOVE,
    rowAt(
      'moveShip',
      'move',
      subtractWhen(
        (m) =>
          movesBetween(
            m,
            (c) => inRegion(c, 'badlands'),
            (c) => !inRegion(c, 'badlands'),
          ),
        1,
      ),
    ),
  ),
]);
