import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Soliton Wave', [
  // Each copy adds +1. The clause on an opponent's ship waits for an opponent on the table (#1758).
  modifier('Each ship in play is Range +1.', ALWAYS, rowAt('core', 'shipsOnRows', { range: 1 })),
]);
