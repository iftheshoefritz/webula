import { rowAt, shipAttributes } from '../../modifiers/builders';
import { crewPersonnel, hasAffiliation, hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Keldon Advanced', [
  modifier(
    'While your [Car] Intelligence personnel is aboard this ship, this ship is attributes +2.',
    WHILE,
    rowAt(
      'self',
      'self',
      shipAttributes(({ source }) =>
        crewPersonnel(source).some((p) => hasAffiliation(p, 'cardassian') && hasSkill(p, 'intelligence')) ? 2 : 0,
      ),
    ),
  ),
]);
