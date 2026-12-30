import { rowAt, shipAttributes } from '../../modifiers/builders';
import { crewPersonnel } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard("Te'nari Resistance Flagship", [
  // The keyword "Bajoran Resistance".
  modifier(
    'While you command three Bajoran Resistance personnel aboard this ship, it is attributes +2.',
    WHILE,
    rowAt(
      'self',
      'self',
      shipAttributes(({ source }) =>
        crewPersonnel(source).filter((p) =>
          String(p.row?.keywords ?? '')
            .toLowerCase()
            .includes('bajoran resistance'),
        ).length >= 3
          ? 2
          : 0,
      ),
    ),
  ),
]);
