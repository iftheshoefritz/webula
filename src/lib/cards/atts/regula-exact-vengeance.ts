import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';
import { rowAt } from '../../modifiers/builders';

export default defineCard('Regula Exact Vengeance', [
  // (#2926) Read where the table view builds its missions (`pointsChangeOf`): while this mission is complete, each
  // mission in the player's slots with a printed span of 4 or more, this one too, is worth 5 more, so the point box and
  // every "worth 40 or more" reader read the current points. A headquarters mission is worth no points, so it gains
  // none. Scoring stays manual.
  modifier(
    'While this mission is complete, each of your missions with span 4 or more is worth 5 more points.',
    WHILE,
    rowAt('mission', 'any', { points: ({ slot, mission }) => (slot.completed && (mission.span ?? 0) >= 4 ? 5 : 0) }),
  ),
]);
