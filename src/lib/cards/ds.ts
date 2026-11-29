// The card definitions of DS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { ordered } from './effectAbilities';
import { draw } from '../effectSteps';
import { ONCE_EACH_TURN } from '../useLimit';

export const DS: CardDefinition[] = [
  defineCard('Charles Tucker III Horse Trader', [
    // "Order - Place your equipment present on the bottom of its owner's deck to draw two cards. You may do this
    // only once each turn."
    ordered({
      text: "Place your equipment present on the bottom of its owner's deck to draw two cards. You may do this only once each turn.",
      cost: { kind: 'placePresentOnBottom', types: ['equipment'], text: 'your equipment present' },
      limit: ONCE_EACH_TURN,
      steps: [draw(2)],
    }),
  ]),
];
