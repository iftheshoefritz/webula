import { rowAt, shipAttributes } from '../../modifiers/builders';
import { crewPersonnel, hasIcon, printedOf } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Wesley Crusher Battleship Helmsman', [
  // Another personnel of the crew: Wesley is [TNG] with a cost of 4 himself. The skills are not modelled here.
  modifier(
    'While your [TNG] personnel who has a cost of 4 or more is present, the ship this personnel is aboard is attributes +1 and this personnel gains Geology and Science.',
    WHILE,
    rowAt(
      'aboard',
      'itsShip',
      shipAttributes(({ source, target }) =>
        crewPersonnel(target).some((p) => p.id !== source.id && hasIcon(p, 'tng') && printedOf(p, 'cost') >= 4) ? 1 : 0,
      ),
    ),
  ),
]);
