import { destroyEvent } from '../../effectSteps';
import { defineCard } from '../model';

const BRUNT_ORDER =
  "If an opponent commands more events in his or her core than you, return this personnel to his owner's hand to destroy an event.";

// "Order - If an opponent commands more events in his or her core than you, return this personnel to his owner's
// hand to destroy an event." (#2021) A practice game has no opponent, so the condition is shown, not checked, and
// the event destroyed is one of the player's own (`destroyEventCandidates`).
export default defineCard('Brunt FCA Liquidator', [
  {
    clause: `Order - ${BRUNT_ORDER}`,
    is: 'action',
    opens: { order: true },
    model: {
      concern: 'order',
      row: {
        text: BRUNT_ORDER,
        condition: {
          kind: 'unchecked',
          needs: "needs the opponent's core",
          text: 'an opponent commands more events in his or her core than you',
        },
        cost: [{ kind: 'return', of: { kind: 'thisCard' } }],
        steps: [destroyEvent()],
      },
    },
  },
]);
