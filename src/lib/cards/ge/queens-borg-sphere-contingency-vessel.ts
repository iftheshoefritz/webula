import { rowAt, attributes } from '../../modifiers/builders';
import { isPersonnel, hasWord } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard("Queen's Borg Sphere Contingency Vessel", [
  modifier(
    'While this ship is at a [Bor] mission, personnel aboard it are attributes +1.',
    WHILE,
    rowAt(
      'shipRow',
      'crew',
      attributes(({ slot, target }) => (isPersonnel(target) && hasWord(slot?.card?.row?.affiliation, 'bor') ? 1 : 0)),
    ),
  ),
  // (#2840) Whatever its staffing requirements: {Borg Queen} by card title.
  modifier('While your Borg Queen is aboard this ship, it is staffed.', WHILE, rowAt('self', 'self', { staffedByTitle: 'borg queen' })),
]);
