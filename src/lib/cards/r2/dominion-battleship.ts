import { rowAt, shipAttributes } from '../../modifiers/builders';
import { crewPersonnel, speciesOf } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Dominion Battleship', [
  // Each species once.
  modifier(
    "This ship is attributes +1 for each of these species you have aboard it: Changeling, Jem'Hadar, Vorta.",
    ALWAYS,
    rowAt(
      'self',
      'self',
      shipAttributes(
        ({ source }) =>
          ['changeling', "jem'hadar", 'vorta'].filter((species) => crewPersonnel(source).some((p) => speciesOf(p) === species)).length,
      ),
    ),
  ),
]);
