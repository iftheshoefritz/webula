import { firstCompletedMissionType } from '../../tableView';
import { rowAt } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Travis Mayweather Space Boomer', [
  // [SF] is the ship's affiliation (#2739).
  modifier(
    'While this personnel is aboard your [SF] ship and the first mission you completed this game was a space mission, that ship is Range +2.',
    WHILE,
    rowAt('aboard', 'itsShip', {
      range: ({ view, target }) => (hasAffiliation(target, 'starfleet') && firstCompletedMissionType(view) === 's' ? 2 : 0),
    }),
  ),
]);
