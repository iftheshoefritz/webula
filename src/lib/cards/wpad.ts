// The card definitions of WPAD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { ordered } from './effectAbilities';
import { defineCard, type CardDefinition } from './model';

export const WPAD: CardDefinition[] = [
  defineCard('Moment of Triumph', [
    // (#2558) "Order - Stop your Genetically Enhanced personnel to destroy an event with a cost less than that
    // personnel's." An interrupt's order, used from the hand (#2402). The stop records the printed cost of the personnel
    // (`recordCost`), and the destroy takes only an event of a printed cost below it. Its first clause, "When an event
    // is played, if the number of Genetically Enhanced personnel you command is greater than the cost of that event,
    // prevent that event and place it in its owner's discard pile.", prevents an opponent's event and stays unmodelled.
    ordered({
      text: "Stop your Genetically Enhanced personnel to destroy an event with a cost less than that personnel's.",
      cost: [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], keywords: ['genetically enhanced'] }],
            text: 'your Genetically Enhanced personnel',
            recordCost: true,
          },
        },
      ],
      steps: [{ kind: 'destroy', of: { kind: 'eventsInPlay', costLessThan: 'stoppedCost' } }],
    }),
  ]),
];
