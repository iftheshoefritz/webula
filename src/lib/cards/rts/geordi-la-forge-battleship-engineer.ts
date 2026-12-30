import { placeShip } from '../../effectSteps';
import { defineCard } from '../model';

const GEORDI_ORDER =
  "If this personnel is present with your personnel who has a cost of 4 or more and he is aboard your [TNG] ship, return him to his owner's hand to place that ship at your mission.";

// "Order - If this personnel is present with your personnel who has a cost of 4 or more and he is aboard your [TNG]
// ship, return him to his owner's hand to place that ship at your mission." (#2021) "That ship" is the one he was
// aboard when he returned to hand; "your mission" is any mission of the player's but the one the ship is at. The
// condition is shown, not checked.
export default defineCard('Geordi La Forge Battleship Engineer', [
  {
    clause: `Order - ${GEORDI_ORDER}`,
    is: 'action',
    opens: { order: true },
    model: {
      concern: 'order',
      row: {
        text: GEORDI_ORDER,
        condition: {
          kind: 'unchecked',
          needs: 'a check of his crew and his ship',
          text: 'this personnel is present with your personnel who has a cost of 4 or more and he is aboard your [TNG] ship',
        },
        cost: [{ kind: 'return', of: { kind: 'thisCard' } }],
        steps: [placeShip('your mission')],
      },
    },
  },
]);
