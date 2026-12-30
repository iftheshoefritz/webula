import { rowAt, others } from '../../modifiers/builders';
import { each } from '../../modifiers/model';
import { hasIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Slar Gorn Slave Master', [
  // The others: Slar, [AU], is not present with himself.
  modifier(
    'This personnel is Cunning +1 and Strength +1 for each [AU] personnel present.',
    ALWAYS,
    rowAt(
      'self',
      'self',
      each(['cunning', 'strength'], (c) => others(c, (p) => hasIcon(p, 'au'))),
    ),
  ),
]);
