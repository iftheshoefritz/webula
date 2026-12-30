import { rowAt, quadrantOf, otherEnd } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

export default defineCard('Barzan Wormhole Preliminary Incursion', [
  modifier(
    'When a ship is about to move between this mission and a non-[AQ] mission, do not add 2 to the span total of those missions.',
    ABOUT_TO_MOVE,
    rowAt('moveMission', 'move', { quadrantWaiver: (m) => quadrantOf(otherEnd(m)) !== 'a' }),
  ),
]);
