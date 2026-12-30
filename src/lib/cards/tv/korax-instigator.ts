import { rowAt, others } from '../../modifiers/builders';
import { hasIcon, hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';
import { costAction } from '../costAbilities';
import { twoPaKlingons } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';

export default defineCard('Korax Instigator', [
  // The others: Korax is not present with himself.
  modifier(
    'This personnel is Strength +1 for each [Pa][Kli] personnel present.',
    ALWAYS,
    rowAt('self', 'self', { strength: (c) => others(c, (p) => hasIcon(p, 'pa') && hasAffiliation(p, 'klingon')) }),
  ),
  costAction(
    'When you play this personnel, if you command two [Pa] Klingons, this personnel is cost -1.',
    withRows({ title: 'Korax Instigator', label: 'Korax', family: 'ownCost' }, twoPaKlingons(1)),
  ),
]);
