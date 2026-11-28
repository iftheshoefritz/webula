// The card definitions of OD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier } from './modifierAbilities';

export const OD: CardDefinition[] = [
  defineCard('Think Tank Ship Ivory Tower', [
    modifier(
      'Each Think Tank personnel aboard this ship gains Telepathy.',
      ALWAYS,
      rowAt('shipRow', 'crew', { skills: { gain: ['Telepathy'], who: { keyword: 'think tank' } } })
    ),
  ]),
];
