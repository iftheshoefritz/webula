import { unstop } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

const ORDER = 'Lose 5 points to unstop up to two stopped Bajoran Resistance personnel present. You may do this only once each turn.';

// "Order - Lose 5 points to unstop up to two stopped Bajoran Resistance personnel present. You may do this only once
// each turn." (#2020) Present: in his away team or crew. He is never one: only an unstopped card uses an order.
export default defineCard('Furel Resistance Scout', [
  {
    clause: `Order - ${ORDER}`,
    is: 'action',
    opens: { order: true },
    limit: ONCE_EACH_TURN,
    model: {
      concern: 'order',
      row: {
        text: ORDER,
        cost: [{ kind: 'score', points: -5 }],
        limit: ONCE_EACH_TURN,
        steps: [
          unstop(2, 'stopped Bajoran Resistance personnel present', [{ types: ['personnel'], keywords: ['bajoran resistance'] }], {
            present: true,
          }),
        ],
      },
    },
  },
]);
