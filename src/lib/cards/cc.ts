// The card definitions of CC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { discardACard } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';

export const CC: CardDefinition[] = [
  defineCard('Yassim Vocal Martyr', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
];
