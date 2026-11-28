// The card definitions of BoT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { mustCommand } from './modifierAbilities';

export const BoT: CardDefinition[] = [defineCard('Strength in Numbers', [mustCommand('event', 3, '[Bor]')])];
