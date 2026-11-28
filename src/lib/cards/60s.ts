// The card definitions of 60S, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { hasKeyword, printedOf } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, modifier } from './modifierAbilities';

export const SET_60S: CardDefinition[] = [
  defineCard('Soliton Wave', [
    // Each copy adds +1. The clause on an opponent's ship waits for an opponent on the table (#1758).
    modifier('Each ship in play is Range +1.', ALWAYS, rowAt('core', 'shipsOnRows', { range: 1 })),
  ]),
  defineCard('Shadows of the Night', [
    // Every slot of the table is the player's. A set value: `spanOf` applies it before the reductions (#1827).
    modifier(
      "Plays in your core. When the Range required to move a ship to or from its owner's space mission is 4 or less, if that ship is Temporal or costs 3 or more, the Range required becomes 5.",
      ABOUT_TO_MOVE,
      rowAt('core', 'move', {
        span: {
          set: ({ from, to, ship }, total) =>
            total <= 4 &&
            [from, to].some((m) => String(m.row?.missiontype ?? '').toLowerCase() === 's') &&
            (hasKeyword(ship, 'temporal') || printedOf(ship, 'cost') >= 3)
              ? 5
              : total,
        },
      })
    ),
  ]),
  defineCard("Purple Data's Head", [
    modifier(
      'Each of your non-unique Science personnel present gains Exobiology, Programming, and Transporters.',
      ALWAYS,
      rowAt('group', 'group', {
        skills: { gain: ['Exobiology', 'Programming', 'Transporters'], who: { skill: 'science', unique: false } },
      })
    ),
  ]),
];
