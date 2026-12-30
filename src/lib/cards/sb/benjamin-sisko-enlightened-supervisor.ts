import { rowAt, attributes, when, others } from '../../modifiers/builders';
import { isPersonnel, hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Benjamin Sisko Enlightened Supervisor', [
  // Sisko, [Fed], is +1 himself.
  modifier(
    'While this personnel is present with your [Baj] personnel, each of your [Fed] personnel present is attributes +1.',
    WHILE,
    rowAt(
      'group',
      'group',
      attributes(
        when(
          (c) => isPersonnel(c.target) && hasAffiliation(c.target, 'federation') && others(c, (p) => hasAffiliation(p, 'bajoran')) > 0,
          1,
        ),
      ),
    ),
  ),
]);
