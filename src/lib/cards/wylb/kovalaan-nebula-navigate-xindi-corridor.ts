import { rowAt, subtractWhen, inRegion } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

export default defineCard('Kovalaan Nebula Navigate Xindi Corridor', [
  // A row of the mission card of a slot: every slot of the table is the player's.
  modifier(
    'When your ship is about to move to your Region: Delphic Expanse mission, if this mission is complete, subtract 1 from the Range required.',
    ABOUT_TO_MOVE,
    rowAt(
      'mission',
      'move',
      subtractWhen(
        ({ to, source, view }) => inRegion(to, 'delphic expanse') && view.missions.some((s) => s.card?.id === source.id && s.completed),
        1,
      ),
    ),
  ),
]);
