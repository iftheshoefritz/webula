import { rowAt, shipAttributes } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Groumall Inauspicious Command', [
  // Any number of ships there give +2 once.
  modifier(
    'While you have a ship in your discard pile, this ship is attributes +2.',
    WHILE,
    rowAt(
      'self',
      'self',
      shipAttributes(({ view }) => (view.discard.some((c) => c.type === 'ship') ? 2 : 0)),
    ),
  ),
]);
