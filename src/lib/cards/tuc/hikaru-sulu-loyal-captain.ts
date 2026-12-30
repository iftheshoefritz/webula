import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';
import { rowAt, subtractWhen, shipsAt } from '../../modifiers/builders';
import { defineCard } from '../model';

export default defineCard('Hikaru Sulu Loyal Captain', [
  // The play place is not modelled. Another ship of the player's at the destination; the moving ship is not there yet.
  modifier(
    'When your ship this personnel is aboard is about to move to a mission where you command a ship, subtract 2 from the Range required.',
    ABOUT_TO_MOVE,
    rowAt(
      'aboard',
      'move',
      subtractWhen((m) => shipsAt(m, m.to).length > 0, 2),
    ),
  ),
]);
