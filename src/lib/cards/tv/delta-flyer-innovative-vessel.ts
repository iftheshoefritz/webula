import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';
import { ownPlaceRule, NO_HEADQUARTERS } from '../placeAbilities';

export default defineCard('Delta Flyer Innovative Vessel', [
  // Read from the game text (`playPlaces/parse.ts`, `sameMissionAsShip`): the ship row of each mission with a U.S.S. Voyager.
  ownPlaceRule(
    'While you do not command a headquarters mission, you may play this ship at the same mission as your {U.S.S. Voyager}.',
    NO_HEADQUARTERS,
  ),
  // The crew of the ship on a ship row cannot attempt (#1917).
  modifier(
    'Personnel aboard this ship cannot attempt missions.',
    ALWAYS,
    rowAt('shipRow', 'crew', { attempt: 'forbid' }, { words: 'personnel aboard this ship cannot attempt missions' }),
  ),
]);
