import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

export default defineCard('Expedient Opportunity', [
  modifier(
    'Plays in your core. When a ship is about to move between missions in different quadrants, do not add 2 to the span total of those missions.',
    ABOUT_TO_MOVE,
    rowAt('core', 'move', { quadrantWaiver: () => true }),
  ),
]);
