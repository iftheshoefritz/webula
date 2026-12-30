import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

export default defineCard('Redemption Medical Vessel', [
  // The clause on an opponent's cards is not modelled.
  modifier(
    'When this ship is about to move between two missions, those missions are considered to be in the same quadrant and cards an opponent owns cannot increase their span total.',
    ABOUT_TO_MOVE,
    rowAt('moveShip', 'move', { quadrantWaiver: () => true }),
  ),
]);
