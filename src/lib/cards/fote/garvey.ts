import { rowAt, attributes, when } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Garvey', [
  // In a solo game the player is each player, as Martinez reads it. The skills are not modelled here.
  modifier(
    'While each player has four or more cards in hand, this personnel is attributes +1 and gains Intelligence and Officer.',
    WHILE,
    rowAt('self', 'self', attributes(when(({ view }) => view.hand.length >= 4, 1))),
  ),
]);
