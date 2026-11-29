// The card definitions of SL, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { download, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { defineCard, type CardDefinition } from './model';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';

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
  defineCard('Kaga Melodious Epicure', [
    whenPlayed(
      'When you play this personnel, you may download {Gagh Tek Or}.',
      playDownload('Gagh Tek Or', titled('Gagh Tek Or'))
    ),
  ]),
];
