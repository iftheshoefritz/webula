// The card definitions of Unity, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { headquartersSlots, str } from '../playPlaces/words';
import { keywordEvent } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';

export const Unity: CardDefinition[] = [
  defineCard('Riese System Resolve Trade Dispute', [
    keywordEvent('Riese System', 'When you play a Commodity event, if this mission is complete, that event is cost -1.'),
  ]),
  defineCard('Olarra Chariot of Light', [
    {
      clause: 'When you are about to play a Hologram at your headquarters mission, you may play him or her aboard this ship instead.',
      is: 'continuous',
      opens: { when: 'play.declared' },
      model: {
        concern: 'place',
        row: { aboard: (card, table) => /hologram/.test(str(card.species)) && headquartersSlots(table, card).length > 0 },
      },
    },
  ]),
];
