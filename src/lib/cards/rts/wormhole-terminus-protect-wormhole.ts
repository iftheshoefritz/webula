import { rowAt, inRegion, otherEnd } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

export default defineCard('Wormhole Terminus Protect Wormhole', [
  modifier(
    'When a ship is about to move between this mission and a Region: Bajor System mission, do not add 2 to the span total of those missions.',
    ABOUT_TO_MOVE,
    rowAt('moveMission', 'move', { quadrantWaiver: (m) => inRegion(otherEnd(m), 'bajor system') }),
  ),
]);
