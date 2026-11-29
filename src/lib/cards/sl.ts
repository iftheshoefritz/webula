// The card definitions of SL, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { download, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { defineCard, type CardDefinition } from './model';

export const SL: CardDefinition[] = [
  defineCard('Sonak Recommended Science Officer', [
    // (#1904)
    triggered(
      { when: 'killed' },
      triggerRow(
        'When this personnel is killed, you may download a [TOS] personnel.',
        'self',
        { kind: 'killed', self: true },
        [download(1, 'a [TOS] personnel', [{ types: ['personnel'], icons: ['[tos]'] }]), shuffle()],
        { may: true }
      )
    ),
  ]),
];
