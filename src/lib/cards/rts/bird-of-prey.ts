import { rowAt, weaponsAndShields } from '../../modifiers/builders';
import { counted } from '../../modifiers/model';
import { crewPersonnel, hasAffiliation, printedOf, hasIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Bird-of-Prey', [
  modifier(
    'This ship is Range +1 for each [Rom] personnel aboard who has a cost of 4 or more (Limit +3). This ship is Weapons +1 and Shields +1 for each [Pa][Rom] personnel aboard (Limit +3).',
    ALWAYS,
    rowAt('self', 'self', {
      range: counted(
        ({ source }) => crewPersonnel(source).filter((p) => hasAffiliation(p, 'romulan') && printedOf(p, 'cost') >= 4).length,
        1,
        3,
      ),
      ...weaponsAndShields(
        counted(({ source }) => crewPersonnel(source).filter((p) => hasIcon(p, 'pa') && hasAffiliation(p, 'romulan')).length, 1, 3),
      ),
    }),
  ),
]);
