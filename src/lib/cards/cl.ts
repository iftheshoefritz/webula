// The card definitions of CL, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { removeDamage } from '../effectSteps';
import { ONCE_EACH_TURN } from '../useLimit';
import { defineCard, type CardDefinition } from './model';

export const CL: CardDefinition[] = [
  // The condition "If this personnel is aboard your ship" is shown and not enforced, like every order condition;
  // not aboard a ship, the order removes nothing (#2019).
  defineCard("B'Elanna Torres Straightforward Engineer", [
    {
      clause: 'Order - If this personnel is aboard your ship, discard a card from hand to remove a Damage card from that ship. You may do this only once each turn.',
      is: 'action',
      opens: { order: true },
      limit: ONCE_EACH_TURN,
      model: {
        concern: 'order',
        row: {
          text: 'If this personnel is aboard your ship, discard a card from hand to remove a Damage card from that ship. You may do this only once each turn.',
          cost: { kind: 'discardFromHand', count: 1, text: 'a card' },
          limit: ONCE_EACH_TURN,
          steps: [removeDamage()],
        },
      },
    },
  ]),
];
