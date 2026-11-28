// The card definitions of X, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';

export const X: CardDefinition[] = [
  defineCard('Benjamin Sisko Shipwright', [
    modifier(
      'While this personnel is aboard a [Baj] ship, it is Range +1.',
      WHILE,
      rowAt('aboard', 'itsShip', { range: ({ target }) => (hasAffiliation(target, 'bajoran') ? 1 : 0) })
    ),
  ]),
];
