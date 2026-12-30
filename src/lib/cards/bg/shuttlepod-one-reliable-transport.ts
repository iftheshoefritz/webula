import { rowAt, crowded, subtractWhen, shipsAt } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE, ABOUT_TO_MOVE } from '../modifierAbilities';
import { SHUTTLEPOD } from './shared';

export default defineCard('Shuttlepod One Reliable Transport', [
  modifier(SHUTTLEPOD, WHILE, rowAt('self', 'self', { range: ({ source }) => crowded(source, 5, 2) })),
  // Another [SF] ship at either end: the moving ship stands at the mission it leaves, and is not counted there.
  modifier(
    'When this ship is about to move to or from a mission where you have a [SF] ship, subtract 2 from the Range required.',
    ABOUT_TO_MOVE,
    rowAt(
      'moveShip',
      'move',
      subtractWhen((m) => [m.from, m.to].some((c) => shipsAt(m, c).some((s) => hasAffiliation(s, 'starfleet'))), 2),
    ),
  ),
]);
