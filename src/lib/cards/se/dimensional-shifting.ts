import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Dimensional Shifting', [
  // (#2623) The place of Invasive Transporters (`atOneMission`), of any personnel and equipment, "aboard any ship" of
  // the player's at that mission. The random discard from the hand is the cost, what comes before "to" (Glossary ›
  // actions, p. 15), rolled on the page (`withShuffleOrders`); the interrupt goes to the discard pile.
  ordered({
    text: 'Discard a random card from hand to place any number of your personnel and equipment at one mission aboard any ship at the same mission.',
    cost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
    steps: [
      {
        kind: 'place',
        of: { kind: 'atOneMission', test: [{ types: ['personnel'] }, { types: ['equipment'] }], text: 'your personnel and equipment' },
        to: { kind: 'aboardShipThere' },
      },
    ],
  }),
]);
