import { rowAt, attributes, when } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Nog Bar Owner', [
  modifier(
    'While you have six or more cards in hand, this personnel is attributes +3.',
    WHILE,
    rowAt('self', 'self', attributes(when(({ view }) => view.hand.length >= 6, 3))),
  ),
]);
