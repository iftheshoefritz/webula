import { rowAt, crowded, ganges, weaponsAndShields } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('U.S.S. Ganges One of the First', [
  modifier(
    'While you command more than seven personnel aboard this ship, it is Range -3. This ship is attributes +1 for each [DS9] personnel aboard (limit +5).',
    WHILE,
    rowAt('self', 'self', { range: [({ source }) => crowded(source, 7, 3), ganges], ...weaponsAndShields(ganges) }),
  ),
]);
