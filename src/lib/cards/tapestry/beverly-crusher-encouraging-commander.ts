import { rowAt, attributes, when } from '../../modifiers/builders';
import { rowIsNamed, isPersonnel, hasIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Beverly Crusher Encouraging Commander', [
  // The group is that ship's crew; in an away team she gives nothing. She is unique, so she never counts herself.
  modifier(
    'While this personnel is aboard your {U.S.S. Enterprise-D}, each of your non-unique [TNG] personnel present is attributes +1.',
    WHILE,
    rowAt(
      'group',
      'group',
      attributes(
        when(
          ({ ship, target }) =>
            !!ship &&
            rowIsNamed(ship.row, 'U.S.S. Enterprise-D') &&
            isPersonnel(target) &&
            String(target.row?.unique ?? '').toLowerCase() === 'n' &&
            hasIcon(target, 'tng'),
          1,
        ),
      ),
    ),
  ),
]);
