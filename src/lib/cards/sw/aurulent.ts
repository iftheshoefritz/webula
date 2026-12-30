import { rowAt } from '../../modifiers/builders';
import { rowQuadrant } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

const quadrant = (c: { row: any }) => rowQuadrant(c.row);

export default defineCard('Aurulent', [
  modifier(
    'When this ship is about to move between a non-[GQ] mission and a [GQ] mission, do not add 2 to the span total of those missions.',
    ABOUT_TO_MOVE,
    rowAt('moveShip', 'move', { quadrantWaiver: ({ from, to }) => (quadrant(from) === 'g') !== (quadrant(to) === 'g') }),
  ),
]);
