import { rowAt, shipAttributes } from '../../modifiers/builders';
import { crewPersonnel, speciesOf } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Enterprise Finally Ready to Swim', [
  // A personnel with no species adds none.
  modifier(
    'While you have three different species aboard this ship, it is attributes +2.',
    WHILE,
    rowAt(
      'self',
      'self',
      shipAttributes(({ source }) => (new Set(crewPersonnel(source).map(speciesOf).filter(Boolean)).size >= 3 ? 2 : 0)),
    ),
  ),
]);
