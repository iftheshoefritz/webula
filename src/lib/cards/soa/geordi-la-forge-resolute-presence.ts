import { rowAt, weaponsAndShields } from '../../modifiers/builders';
import { hasWord } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Geordi La Forge Resolute Presence', [
  // Read from the ship's class.
  modifier(
    'While this personnel is aboard your {Galaxy-class ship}, it is Weapons +2 and Shields +2.',
    WHILE,
    rowAt(
      'aboard',
      'itsShip',
      weaponsAndShields(({ target }) => (hasWord(target.row?.class, 'galaxy') ? 2 : 0)),
    ),
  ),
]);
