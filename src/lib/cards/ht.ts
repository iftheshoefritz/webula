// The card definitions of HT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';

export const HT: CardDefinition[] = [
  defineCard('Ah-Kel', [
    whenPlayed(
      'When you play this personnel, you may download {Smuggling Run}.',
      playDownload('Smuggling Run', titled('Smuggling Run'))
    ),
  ]),
];
