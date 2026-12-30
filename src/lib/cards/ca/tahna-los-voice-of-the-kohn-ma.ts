import { rowAt, others } from '../../modifiers/builders';
import { counted, type AmountContext } from '../../modifiers/model';
import { hasWord } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

// The non-Bajorans present with Tahna Los.
const nonBajorans = (c: AmountContext) => others(c, (p) => !hasWord(p.row?.species, 'bajoran'));

export default defineCard('Tahna Los Voice of the Kohn-Ma', [
  // Bajoran is the species.
  modifier(
    'This personnel is Integrity -1 and Strength +1 for each non-Bajoran present (limit -3/+3).',
    ALWAYS,
    rowAt('self', 'self', {
      integrity: counted(nonBajorans, -1, -3),
      strength: counted(nonBajorans, 1, 3),
    }),
  ),
]);
