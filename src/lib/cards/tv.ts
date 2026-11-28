// The card definitions of TV, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { fromDiscardToDeck, shuffle } from '../effectSteps';
import { defineCard, type CardDefinition } from './model';

export const TV: CardDefinition[] = [
  // The cost is paid first, so the four cards it discards may be taken (#2015).
  defineCard('Three of Nine Tactician Drone', [
    {
      clause:
        "Order - Place this personnel on the bottom of her owner's deck and discard four cards from the top of your deck to take up to four cards from your discard pile and shuffle them into your deck.",
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: "Place this personnel on the bottom of her owner's deck and discard four cards from the top of your deck to take up to four cards from your discard pile and shuffle them into your deck.",
          cost: [{ kind: 'placeThisOnBottom' }, { kind: 'discardTop', count: 4 }],
          steps: [fromDiscardToDeck(4), shuffle()],
        },
      },
    },
  ]),
];
