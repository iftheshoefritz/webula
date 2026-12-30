import { rowAt, when, others } from '../../modifiers/builders';
import { isPersonnel, hasIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Kasidy Yates Conflicted Captain', [
  // Four personnel other than Kasidy; she, [Maq], is +2 herself.
  modifier(
    'While present with four [Maq] personnel, each [Maq] personnel present is Strength +2.',
    WHILE,
    rowAt('group', 'group', {
      strength: when((c) => isPersonnel(c.target) && hasIcon(c.target, 'maq') && others(c, (p) => hasIcon(p, 'maq')) >= 4, 2),
    }),
  ),
]);
