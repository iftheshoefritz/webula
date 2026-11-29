// The card definitions of TSOP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { toPlay } from '../modifiers/builders';
import { commands } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { modifier, PLAYED } from './modifierAbilities';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';

export const TSOP: CardDefinition[] = [
  defineCard('Deal With the Count Man', [
    modifier(
      'To play this event, you must command a Thief.',
      PLAYED,
      toPlay(commands({ of: 'personnel', unstopped: true, keyword: 'thief' }, 'a Thief', { text: 'you must command a Thief' }))
    ),
  ]),
  defineCard('Number One Reputable Officer', [
    costAction(
      "You may play this personnel at cost +2 to choose up to three of your personnel in your opponents' brigs and place them at your headquarters mission.",
      mayCostModel(2, 'Free three from brigs')
    ),
  ]),
];
