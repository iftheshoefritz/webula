// The card definitions of ZH, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { mustCommand } from './modifierAbilities';

export const ZH: CardDefinition[] = [defineCard('Particle 010', [mustCommand('event', 3, '[Bor]')])];
