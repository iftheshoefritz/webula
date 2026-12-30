import { rowAt, subtractWhen, slotOf } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

export default defineCard('U.S.S. Enterprise Superior Starship', [
  // (#2957) The mission it leaves is a planet mission the player completed: every slot of the table is the player's.
  // The move reads the table before the ship moves, so `from` is where it stands.
  modifier(
    'When this ship is about to move from your completed planet mission, subtract 2 from the Range required.',
    ABOUT_TO_MOVE,
    rowAt(
      'moveShip',
      'move',
      subtractWhen((m) => {
        const slot = slotOf(m, m.from);
        return !!slot?.completed && slot.type === 'p';
      }, 2),
    ),
  ),
]);
