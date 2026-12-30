import { download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';

// #2022: the cost places two cards of the hand on the bottom of the draw deck in the order picked; the download
// takes one card for each of the player's mission slots marked completed, none with no mission completed. The card
// data writes the keywords "Capture." and "Punishment.".
export default defineCard('Sulan Chief Surgeon', [
  {
    clause:
      'Order - Place two cards from hand on the bottom of your deck to download a Capture or Punishment card for each completed mission you command.',
    is: 'action',
    opens: { order: true },
    model: {
      concern: 'order',
      row: {
        text: 'Place two cards from hand on the bottom of your deck to download a Capture or Punishment card for each completed mission you command.',
        cost: [{ kind: 'place', of: { kind: 'fromHand', count: 2, text: 'two cards' }, to: { kind: 'drawDeckBottom' } }],
        steps: [
          download({ kind: 'perMission', each: 1, test: { completed: true } }, 'a Capture or Punishment card', [
            { keywords: ['capture', 'punishment'] },
          ]),
          shuffle(),
        ],
      },
    },
  },
]);
