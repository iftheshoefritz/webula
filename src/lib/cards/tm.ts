// The card definitions of TM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, toPlay } from '../modifiers/builders';
import { commandsCardTitled } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, PLAYED } from './modifierAbilities';

export const TM: CardDefinition[] = [
  defineCard("They're Still Coming Through!", [
    modifier(
      'To play this event, you must command {To Rule in Hell}.',
      PLAYED,
      toPlay(commandsCardTitled('To Rule in Hell', { text: 'you must command {To Rule in Hell}' }))
    ),
    // A core event sets the fewest personnel an attempt may begin with (#1917).
    modifier(
      'You cannot begin a mission attempt with fewer than six personnel.',
      ALWAYS,
      rowAt('core', 'attempting', { attempt: 'forbid' }, { minAttempting: 6, words: 'you cannot begin a mission attempt with fewer than six personnel' })
    ),
  ]),
];
