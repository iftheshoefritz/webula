// The card definitions of FBtS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { mustCommand } from './modifierAbilities';

export const FBtS: CardDefinition[] = [defineCard('Jean-Luc Picard Compassionate Advocate', [mustCommand('personnel', 3, '[Baj]')])];
