// The card definitions of US, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { toPlay } from '../modifiers/builders';
import { commandsNone } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { modifier, PLAYED } from './modifierAbilities';

export const US: CardDefinition[] = [
  defineCard('To Rule in Hell', [
    modifier(
      'To play this event, you cannot command a headquarters mission.',
      PLAYED,
      toPlay(commandsNone({ of: 'missions', headquarters: true } as const, { text: 'you cannot command a headquarters mission' }))
    ),
  ]),
];
