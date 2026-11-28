// The card definitions of TM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { unstop } from '../effectSteps';
import { ONCE_EACH_TURN } from '../useLimit';
import { defineCard, type CardDefinition } from './model';

const ORDER = 'Lose 5 points to unstop up to four of your Genetically Enhanced personnel. You may do this only once each turn.';

export const TM: CardDefinition[] = [
  // An event that plays in the core. Its order (#2020): "Order - Lose 5 points to unstop up to four of your
  // Genetically Enhanced personnel. You may do this only once each turn." Any away team or crew of the player.
  defineCard("They're Still Coming Through!", [
    {
      clause: `Order - ${ORDER}`,
      is: 'action',
      opens: { order: true },
      limit: ONCE_EACH_TURN,
      model: {
        concern: 'order',
        row: {
          text: ORDER,
          cost: { kind: 'losePoints', count: 5 },
          limit: ONCE_EACH_TURN,
          steps: [unstop(4, 'of your Genetically Enhanced personnel', [{ types: ['personnel'], keywords: ['genetically enhanced'] }])],
        },
      },
    },
  ]),
];
