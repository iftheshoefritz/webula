import { rowAt, subtractWhen, movesBetween, isHeadquartersCard, crowded } from '../../modifiers/builders';
import { crewPersonnel, hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE, WHILE } from '../modifierAbilities';

export default defineCard('U.S.S. Rio Grande Built to Last', [
  // The middle sentence, first, so the model backlog files it under this row (#2154).
  modifier(
    'When this ship is about to move between your headquarters and a non-headquarters mission, subtract 1 from the range required.',
    ABOUT_TO_MOVE,
    rowAt(
      'moveShip',
      'move',
      subtractWhen((m) => movesBetween(m, isHeadquartersCard, (c) => !isHeadquartersCard(c)), 1),
    ),
  ),
  // The first and the last sentences, one row: two rows of a title cannot change the Range from one place. The
  // clause quotes the whole text, the middle sentence that the row above models too.
  modifier(
    'While you command more than seven personnel aboard this ship, it is range -3. When this ship is about to move between your headquarters and a non-headquarters mission, subtract 1 from the range required. While your Engineer is aboard, this ship is Range +1.',
    WHILE,
    rowAt('self', 'self', {
      range: ({ source }) => crowded(source, 7, 3) + (crewPersonnel(source).some((p) => hasSkill(p, 'engineer')) ? 1 : 0),
    }),
  ),
]);
