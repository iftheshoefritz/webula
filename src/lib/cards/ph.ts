// The card definitions of Ph, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { download, shuffle } from '../effectSteps';
import { defineCard, type CardDefinition } from './model';

export const PH: CardDefinition[] = [
  // #2022: the cost places two cards of the hand on the bottom of the draw deck in the order picked; the download
  // takes one card for each of the player's mission slots marked completed, none with no mission completed. The card
  // data writes the keywords "Capture." and "Punishment.".
  defineCard('Sulan Chief Surgeon', [
    {
      clause: 'Order - Place two cards from hand on the bottom of your deck to download a Capture or Punishment card for each completed mission you command.',
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: 'Place two cards from hand on the bottom of your deck to download a Capture or Punishment card for each completed mission you command.',
          cost: { kind: 'placeFromHandOnBottom', count: 2, text: 'two cards' },
          steps: [download({ kind: 'perCompletedMission', each: 1 }, 'a Capture or Punishment card', [{ keywords: ['capture', 'punishment'] }]), shuffle()],
        },
      },
    },
  ]),
];
