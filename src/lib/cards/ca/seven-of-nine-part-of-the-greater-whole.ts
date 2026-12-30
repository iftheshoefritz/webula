import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Seven of Nine Part of the Greater Whole', [
  // (#3052) "Drone" is a keyword. A Drone of her away team or crew, never she: "it is present with any other personnel
  // and equipment aboard the same ship" (Other Important Rules › Present, p. 13). The payment records the Drone's printed
  // cost (`placedCost`), which the draw counts after he has left play.
  ordered({
    text: "Place your Drone present on the bottom of his or her owner's deck to draw a number of cards equal to that Drone's cost.",
    cost: [
      {
        kind: 'place',
        of: { kind: 'present', types: ['personnel'], test: [{ keywords: ['drone'] }], text: 'your Drone present', recordCost: true },
        to: { kind: 'drawDeckBottom' },
      },
    ],
    steps: [{ kind: 'draw', count: { kind: 'recordedCost', of: 'placedCost' } }],
  }),
]);
