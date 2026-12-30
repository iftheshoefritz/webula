import { rowAt, attributes } from '../../modifiers/builders';
import { isPersonnel, hasIcon, hereAt } from '../../modifiers/words';
import { missionAttributes } from '../missionAbilities';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Organia Secure Strategic Base', [
  modifier(
    'Each of your [Pa] personnel at this mission is attributes +1.',
    ALWAYS,
    rowAt(
      'mission',
      'any',
      attributes(({ view, slot, target }) => (isPersonnel(target) && hasIcon(target, 'pa') && hereAt(view, slot!.index, target) ? 1 : 0)),
    ),
  ),
  missionAttributes('Organia', 'Each of your [Pa] personnel at this mission is attributes +1.'),
]);
