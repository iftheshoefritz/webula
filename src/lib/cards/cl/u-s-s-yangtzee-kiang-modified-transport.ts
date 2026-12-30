import { rowAt, subtractWhen, movesBetween, isHeadquartersCard } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';

export default defineCard('U.S.S. Yangtzee Kiang Modified Transport', [
  // The Range -3 and the order are not modelled.
  modifier(
    'When this ship is about to move between your headquarters mission and a non-headquarters mission, subtract 1 from the Range required.',
    ABOUT_TO_MOVE,
    rowAt(
      'moveShip',
      'move',
      subtractWhen((m) => movesBetween(m, isHeadquartersCard, (c) => !isHeadquartersCard(c)), 1),
    ),
  ),
]);
