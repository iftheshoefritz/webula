// The card definitions of En, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';

export const En: CardDefinition[] = [
  defineCard('Akorem Laan Revered Poet', [
    modifier(
      'While two [Baj] personnel are in your discard pile, this personnel is attributes +2.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => view.discard.filter((c) => c.type === 'personnel' && hasAffiliation(c, 'bajoran')).length >= 2, 2)))
    ),
  ]),
  defineCard('Thomas Riker Defiant Leader', [
    modifier(
      'While this personnel is aboard your [Fed] ship, it is Range +2.',
      WHILE,
      rowAt('aboard', 'itsShip', { range: ({ target }) => (hasAffiliation(target, 'federation') ? 2 : 0) })
    ),
  ]),
];
