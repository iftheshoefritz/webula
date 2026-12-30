import { chooseOne, destroyEvent, download, shuffle, draw } from '../../effectSteps';
import { defineCard } from '../model';

export default defineCard('Two of Nine Transtator Drone', [
  // The player picks the option once the cost is paid (#2018); only its steps run. The download has no type: any
  // card of the draw deck with a printed cost of 5 or more.
  {
    clause:
      "Order - Place this personnel on the bottom of his owner's deck to choose one: destroy an event; download a card that has a cost of 5 or more; or draw three cards.",
    is: 'action',
    opens: { order: true },
    model: {
      concern: 'order',
      row: {
        text: "Place this personnel on the bottom of his owner's deck to choose one: destroy an event; download a card that has a cost of 5 or more; or draw three cards.",
        cost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }],
        steps: [
          chooseOne(
            { text: 'destroy an event', steps: [destroyEvent()] },
            {
              text: 'download a card that has a cost of 5 or more',
              steps: [download(1, 'a card that has a cost of 5 or more', [{ costAtLeast: 5 }]), shuffle()],
            },
            { text: 'draw three cards', steps: [draw(3)] },
          ),
        ],
      },
    },
  },
]);
