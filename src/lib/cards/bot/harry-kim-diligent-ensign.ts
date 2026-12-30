import { placeShip } from '../../effectSteps';
import { defineCard } from '../model';

const HARRY_ORDER =
  "If you command four [DQ] space missions and this personnel is aboard your [Voy] ship, return him to his owner's hand to place that ship at one of those missions.";

// "Order - If you command four [DQ] space missions and this personnel is aboard your [Voy] ship, return him to his
// owner's hand to place that ship at one of those missions." (#2021) "Those missions" are the player's [DQ] space
// missions, but the one the ship is at. The condition is shown, not checked.
export default defineCard('Harry Kim Diligent Ensign', [
  {
    clause: `Order - ${HARRY_ORDER}`,
    is: 'action',
    opens: { order: true },
    model: {
      concern: 'order',
      row: {
        text: HARRY_ORDER,
        condition: {
          kind: 'unchecked',
          needs: 'a count of his missions and a check of his ship',
          text: 'you command four [DQ] space missions and this personnel is aboard your [Voy] ship',
        },
        cost: [{ kind: 'return', of: { kind: 'thisCard' } }],
        steps: [placeShip('one of your [DQ] space missions', { quadrant: 'd', missionType: 'space' })],
      },
    },
  },
]);
