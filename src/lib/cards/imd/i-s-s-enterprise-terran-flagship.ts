import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE, mustCommand } from '../modifierAbilities';

export default defineCard('I.S.S. Enterprise Terran Flagship', [
  // Range only.
  modifier(
    'While you have no cards in your hand, this ship is Range +2.',
    WHILE,
    rowAt('self', 'self', { range: ({ view }) => (view.hand.length === 0 ? 2 : 0) }),
  ),
  mustCommand('ship', 3, '[AU]'),
]);
