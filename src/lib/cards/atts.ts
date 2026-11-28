// The card definitions of ATtS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, completedCount, rowAt, when } from '../modifiers/builders';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';

export const ATtS: CardDefinition[] = [
  defineCard('Nadia Myers', [
    modifier(
      'While you command two completed space missions, this personnel is attributes +2.',
      WHILE,
      rowAt('self', 'self', attributes(when(({ view }) => completedCount(view, 's') >= 2, 2)))
    ),
  ]),
];
