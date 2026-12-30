import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Rokassa Tampering Vessel', [
  modifier(
    'While your corresponding Commander is aboard this ship, each [Car] personnel aboard this ship gains [AU].',
    WHILE,
    rowAt('shipRow', 'crew', { icons: { who: { affiliation: 'cardassian' }, gain: ['[au]'], commanderAboard: true } }),
  ),
]);
