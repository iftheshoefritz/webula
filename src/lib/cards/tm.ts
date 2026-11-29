// The card definitions of TM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { unstop } from '../effectSteps';
import { rowAt, toPlay } from '../modifiers/builders';
import { commandsCardTitled } from '../tableView';
import { ONCE_EACH_TURN } from '../useLimit';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, PLAYED } from './modifierAbilities';

const ORDER = 'Lose 5 points to unstop up to four of your Genetically Enhanced personnel. You may do this only once each turn.';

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
    // Its order (#2020): "Order - Lose 5 points to unstop up to four of your Genetically Enhanced personnel. You may
    // do this only once each turn." Any away team or crew of the player.
    {
      clause: `Order - ${ORDER}`,
      is: 'action',
      opens: { order: true },
      limit: ONCE_EACH_TURN,
      model: {
        concern: 'order',
        row: {
          text: ORDER,
          cost: { kind: 'losePoints', count: 5 },
          limit: ONCE_EACH_TURN,
          steps: [unstop(4, 'of your Genetically Enhanced personnel', [{ types: ['personnel'], keywords: ['genetically enhanced'] }])],
        },
      },
    },
  ]),
];
