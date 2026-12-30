import { rowAt, shipAttributes } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Vidiian Grappling Claw', [
  // Only the Damage clause: the core row on an opponent's ships and the move at the end of their turn are not modelled.
  modifier('Damage - This ship is attributes -2.', ALWAYS, rowAt('placedOnShip', 'itsShip', shipAttributes(-2))),
]);
