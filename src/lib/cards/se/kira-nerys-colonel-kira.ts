import { rowAt, attributes, when, others } from '../../modifiers/builders';
import { isPersonnel, hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Kira Nerys Colonel Kira', [
  modifier(
    'While this personnel is present with your [Fed] personnel, each of your other [Baj] personnel present is attributes +1.',
    WHILE,
    rowAt(
      'group',
      'group',
      attributes(
        when(
          (c) =>
            c.target.id !== c.source.id &&
            isPersonnel(c.target) &&
            hasAffiliation(c.target, 'bajoran') &&
            others(c, (p) => hasAffiliation(p, 'federation')) > 0,
          1,
        ),
      ),
    ),
  ),
]);
