import { fromDiscardToDeck, shuffle } from '../../effectSteps';
import { defineCard } from '../model';

// The cost is paid first, so the four cards it discards may be taken (#2015).
export default defineCard('Three of Nine Tactician Drone', [
  {
    clause:
      "Order - Place this personnel on the bottom of her owner's deck and discard four cards from the top of your deck to take up to four cards from your discard pile and shuffle them into your deck.",
    is: 'action',
    opens: { order: true },
    model: {
      concern: 'order',
      row: {
        text: "Place this personnel on the bottom of her owner's deck and discard four cards from the top of your deck to take up to four cards from your discard pile and shuffle them into your deck.",
        cost: [
          { kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } },
          { kind: 'discard', of: { kind: 'drawDeckTop', count: 4 } },
        ],
        steps: [fromDiscardToDeck(4), shuffle()],
      },
    },
  },
]);
