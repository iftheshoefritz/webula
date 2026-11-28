// The card definitions of TSOP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { toPlay } from '../modifiers/builders';
import { commands } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { modifier, PLAYED } from './modifierAbilities';

export const TSOP: CardDefinition[] = [
  defineCard('Deal With the Count Man', [
    modifier(
      'To play this event, you must command a Thief.',
      PLAYED,
      toPlay(commands({ of: 'personnel', unstopped: true, keyword: 'thief' }, 'a Thief', { text: 'you must command a Thief' }))
    ),
  ]),
];
