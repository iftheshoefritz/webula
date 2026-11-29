// The card definitions of AoY, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { COMPLETED, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';

export const AoY: CardDefinition[] = [
  defineCard('Gateway Flee in Terror', [
    missionAbility('Gateway', 'When you complete this mission, flip it over.', COMPLETED, { trigger: 'onComplete', completion: { kind: 'flip' } }),
  ]),
];
