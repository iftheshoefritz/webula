// The card definitions of XX, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { ordered, resolvedAs } from './effectAbilities';
import { drawIfPicked, drawUpTo, shuffle } from '../effectSteps';
import { ONCE_EACH_TURN } from '../useLimit';

export const XX: CardDefinition[] = [
  defineCard('Second Edition', [
    // "Download a copy of a personnel you command. If that personnel is an [AU] personnel, draw a card.
    // Destroy this event." A copy is a card of the same title; the brig is not commanded.
    resolvedAs('Download a copy of a personnel you command. If that personnel is an [AU] personnel, draw a card. Destroy this event.', [
      { kind: 'download', of: { kind: 'copyOfCommanded' }, upTo: 1, to: { kind: 'hand' } },
      shuffle(),
      drawIfPicked([{ icons: ['[au]'] }], 1),
    ]),
  ]),
  defineCard('Henry Archer Trailblazing Engineer', [
    // "Order - Discard a [SF] ship from hand to draw up to two cards. You may do this only once each turn."
    ordered({
      text: 'Discard a [SF] ship from hand to draw up to two cards. You may do this only once each turn.',
      cost: [
        {
          kind: 'discard',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['ship'], affiliations: ['starfleet'] }], text: 'a [SF] ship' },
        },
      ],
      limit: ONCE_EACH_TURN,
      steps: [drawUpTo(2, false)],
    }),
  ]),
];
