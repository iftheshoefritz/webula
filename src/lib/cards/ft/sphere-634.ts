import { rowAt } from '../../modifiers/builders';
import { rowQuadrant } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

const quadrant = (c: { row: any }) => rowQuadrant(c.row);

export default defineCard('Sphere 634', [
  modifier(
    'When this ship is about to move between an [AQ] mission and a [DQ] mission, do not add 2 to the span total of those missions.',
    ABOUT_TO_MOVE,
    rowAt('moveShip', 'move', { quadrantWaiver: ({ from, to }) => [quadrant(from), quadrant(to)].sort().join('') === 'ad' }),
  ),
]);
