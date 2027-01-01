import { rowAt, weaponsAndShields, when } from '../../modifiers/builders';
import type { AmountContext } from '../../modifiers/model';
import { isShip } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

// The target is the view's ship, staffed under the requirements the added [Cmd] changed (#3271).
const staffedShip = ({ target }: AmountContext) => isShip(target) && target.staffed === true;

export default defineCard('Special Modifications', [
  // "Plays in your core." Each ship on the solo table is the player's.
  modifier(
    'Add [Cmd] to the staffing requirements of each of your ships.',
    ALWAYS,
    rowAt('core', 'shipsOnRows', { staffing: { add: ['[cmd]'] } }),
  ),
  // "attributes +1" of a ship: its Range, read from the core's `shipsOnRows` rows, and its Weapons and Shields, read from its `any` rows.
  modifier('Each of your staffed ships is attributes +1.', ALWAYS, rowAt('core', 'shipsOnRows', { range: when(staffedShip, 1) })),
  modifier('Each of your staffed ships is attributes +1.', ALWAYS, rowAt('core', 'any', weaponsAndShields(when(staffedShip, 1)))),
]);
