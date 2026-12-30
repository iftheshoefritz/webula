import { rowAt, attributes, when } from '../../modifiers/builders';
import { isPersonnel, hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard("Hoshi Sato Captain's Woman", [
  // Hoshi is +1 once, with Leadership or without.
  modifier(
    'While you have no cards in hand, this personnel and each of your Leadership personnel present are attributes +1.',
    WHILE,
    rowAt(
      'group',
      'group',
      attributes(
        when(
          ({ view, source, target }) =>
            view.hand.length === 0 && isPersonnel(target) && (target.id === source.id || hasSkill(target, 'leadership')),
          1,
        ),
      ),
    ),
  ),
]);
