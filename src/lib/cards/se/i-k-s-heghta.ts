import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard("I.K.S. Hegh'ta", [
  modifier(
    'While this ship is at a space mission, it is Weapons +2.',
    WHILE,
    rowAt('self', 'self', { weapons: ({ slot }) => (slot?.type === 's' ? 2 : 0) }),
  ),
]);
