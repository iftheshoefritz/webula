import { rowAt, when } from '../../modifiers/builders';
import { isEquipment, hasKeyword } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard("Miles O'Brien Ill-Equipped Storyteller", [
  // An equipment with the Orb keyword in his group. The skill is not modelled here.
  modifier(
    'While this personnel is equipped with an Orb, he is Integrity +2 and gains Anthropology.',
    WHILE,
    rowAt('self', 'self', { integrity: when(({ group }) => (group ?? []).some((c) => isEquipment(c) && hasKeyword(c, 'orb')), 2) }),
  ),
]);
