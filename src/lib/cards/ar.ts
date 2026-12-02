// The card definitions of AR, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { printedHeadquartersRule } from './placeAbilities';

export const AR: CardDefinition[] = [
  defineCard('Cardassia Prime Subjugated Planet', [printedHeadquartersRule('You may play [Dom] cards and equipment at this mission.')]),
];
