import { rowAt, shipAttributes } from '../../modifiers/builders';
import { counted } from '../../modifiers/model';
import { hasWholeIcon, crewPersonnel, hasIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Nog Defiant Captain', [
  // Nog, [Fut], counts himself. The icon of the ship is read whole.
  modifier(
    'While this personnel is aboard your [DS9] ship, it is attributes +1 for each [Fut] personnel aboard (limit +4).',
    WHILE,
    rowAt(
      'aboard',
      'itsShip',
      shipAttributes(
        counted(({ target }) => (hasWholeIcon(target, '[ds9]') ? crewPersonnel(target).filter((p) => hasIcon(p, 'fut')).length : 0), 1, 4),
      ),
    ),
  ),
]);
