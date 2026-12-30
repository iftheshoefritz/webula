import { rowAt, attributes } from '../../modifiers/builders';
import { isPersonnel, hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Calisthenics Opponent', [
  // He has Security, so he counts himself.
  modifier(
    'This personnel is attributes +1 for each of your Security personnel present.',
    ALWAYS,
    rowAt(
      'self',
      'self',
      attributes(({ group }) => (group ?? []).filter((p) => isPersonnel(p) && hasSkill(p, 'security')).length),
    ),
  ),
]);
