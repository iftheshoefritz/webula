import { rowAt, attributes, when, completedCount } from '../../modifiers/builders';
import { isPersonnel, hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Bridon', [
  // Bridon, [Vid], is +1 himself.
  modifier(
    'While you do not command a completed mission, each of your [Vid] personnel present is attributes +1.',
    WHILE,
    rowAt(
      'group',
      'group',
      attributes(when(({ view, target }) => isPersonnel(target) && hasAffiliation(target, 'vidiian') && completedCount(view) === 0, 1)),
    ),
  ),
]);
