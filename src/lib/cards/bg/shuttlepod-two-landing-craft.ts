import { rowAt, crowded, subtractWhen, slotOf } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE, ABOUT_TO_MOVE } from '../modifierAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { SHUTTLEPOD } from './shared';

export default defineCard('Shuttlepod Two Landing Craft', [
  modifier(SHUTTLEPOD, WHILE, rowAt('self', 'self', { range: ({ source }) => crowded(source, 5, 2) })),
  // (#2957) Either end a space mission of the player's: every slot of the table is the player's. The limit is the
  // reduction's own (`onceEachTurn`): the first move of the turn it takes something off records it, and a later move
  // that turn pays its full span. The move is taken with the reduction applied, as Shuttlepod One's, not offered.
  {
    ...modifier(
      'When this ship is about to move to or from your space mission, subtract 3 from the Range required. You may do this only once each turn.',
      ABOUT_TO_MOVE,
      rowAt(
        'moveShip',
        'move',
        subtractWhen((m) => [m.from, m.to].some((c) => slotOf(m, c)?.type === 's'), 3, { onceEachTurn: true }),
      ),
    ),
    limit: ONCE_EACH_TURN,
  },
]);
