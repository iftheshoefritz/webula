import { rowAt, attributes, when, others } from '../../modifiers/builders';
import { hasAffiliation, hasKeyword } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Emanuel Stevens', [
  // He is an [SF] Dissident himself, and is not present with himself. The skill is not modelled here.
  modifier(
    'While this personnel is present with a stopped [SF] Dissident personnel, he is attributes +1 and gains Geology.',
    WHILE,
    rowAt(
      'self',
      'self',
      attributes(when((c) => others(c, (p) => p.stopped && hasAffiliation(p, 'starfleet') && hasKeyword(p, 'dissident')) > 0, 1)),
    ),
  ),
]);
