import { rowAt, attributes, when, others } from '../../modifiers/builders';
import { hasKeyword } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Malcolm Reed Enthusiastic Major', [
  // He is a MACO himself, and is not present with himself. The skills are not modelled here.
  modifier(
    'While your MACO is present, if you have no cards in hand, this personnel is attributes +1 and gains Leadership and Security.',
    WHILE,
    rowAt('self', 'self', attributes(when((c) => c.view.hand.length === 0 && others(c, (p) => hasKeyword(p, 'maco')) > 0, 1))),
  ),
]);
