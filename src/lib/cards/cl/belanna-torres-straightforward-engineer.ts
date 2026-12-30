import { removeDamage } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

// The condition "If this personnel is aboard your ship" is shown and not enforced, like every order condition;
// not aboard a ship, the order removes nothing (#2019).
export default defineCard("B'Elanna Torres Straightforward Engineer", [
  {
    clause:
      'Order - If this personnel is aboard your ship, discard a card from hand to remove a Damage card from that ship. You may do this only once each turn.',
    is: 'action',
    opens: { order: true },
    limit: ONCE_EACH_TURN,
    model: {
      concern: 'order',
      row: {
        text: 'If this personnel is aboard your ship, discard a card from hand to remove a Damage card from that ship. You may do this only once each turn.',
        cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
        limit: ONCE_EACH_TURN,
        steps: [removeDamage()],
      },
    },
  },
]);
