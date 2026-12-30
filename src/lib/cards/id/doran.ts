import { rowAt, attributes, when, otherCommanded } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Doran', [
  // Doran counts the other [Car] personnel: his printed affiliation is not Cardassian, so two Dorans do not
  // satisfy each other. The skill and the icon are not modelled here.
  modifier(
    'While you command three [Car] personnel, this personnel is attributes +1, gains Archaeology, and becomes [Car].',
    WHILE,
    rowAt('self', 'self', attributes(when((c) => otherCommanded(c, (p) => hasAffiliation(p, 'cardassian')) >= 3, 1))),
  ),
]);
