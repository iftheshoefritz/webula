import { toPlay } from '../../modifiers/builders';
import { commands } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ownPlaceRule, NO_HEADQUARTERS } from '../placeAbilities';

export default defineCard('Delta Flyer Rebuilt "Hot Rod"', [
  modifier(
    'To play this ship, you must command four space missions.',
    PLAYED,
    toPlay(commands({ of: 'missions', type: 's' }, 'space missions', { min: 4, text: 'you must command four space missions' })),
  ), // Read from the game text (`playPlaces/parse.ts`, `sameMissionAsShip`): the ship row of each mission with a U.S.S. Voyager.
  ownPlaceRule(
    'While you do not command a headquarters mission, you may play this ship at the same mission as your {U.S.S. Voyager}.',
    NO_HEADQUARTERS,
  ),
]);
