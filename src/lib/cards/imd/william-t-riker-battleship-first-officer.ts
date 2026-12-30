import { rowAt, attributes, when, others } from '../../modifiers/builders';
import { hasIcon, printedOf } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('William T. Riker Battleship First Officer', [
  // Another personnel: Riker is [TNG] with a cost of 4 himself, and is not present with himself.
  modifier(
    'While your [TNG] personnel who has a cost of 4 or more is present, this personnel is attributes +2.',
    WHILE,
    rowAt('self', 'self', attributes(when((c) => others(c, (p) => hasIcon(p, 'tng') && printedOf(p, 'cost') >= 4) > 0, 2))),
  ),
]);
