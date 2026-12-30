import { rowAt, attributes } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Brennan Scott', [
  // The readers floor each value at 0.
  modifier(
    'This personnel is attributes -1 for each card in your hand.',
    ALWAYS,
    rowAt(
      'self',
      'self',
      attributes(({ view }) => -view.hand.length),
    ),
  ),
]);
