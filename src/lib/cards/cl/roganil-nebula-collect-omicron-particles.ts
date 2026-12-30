import { rowAt, subtractWhen, quadrantOf, otherEnd } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

export default defineCard('Roganil Nebula Collect Omicron Particles', [
  modifier(
    'When a ship is about to move between this mission and another [DQ] mission, subtract 1 from the Range required.',
    ABOUT_TO_MOVE,
    rowAt(
      'moveMission',
      'move',
      subtractWhen((m) => quadrantOf(otherEnd(m)) === 'd', 1),
    ),
  ),
]);
