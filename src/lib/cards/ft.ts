// The card definitions of FT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { rowQuadrant } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, modifier, mustCommand } from './modifierAbilities';

const quadrant = (c: { row: any }) => rowQuadrant(c.row);

export const FT: CardDefinition[] = [
  defineCard('Sphere 634', [
    modifier(
      'When this ship is about to move between an [AQ] mission and a [DQ] mission, do not add 2 to the span total of those missions.',
      ABOUT_TO_MOVE,
      rowAt('moveShip', 'move', { quadrantWaiver: ({ from, to }) => [quadrant(from), quadrant(to)].sort().join('') === 'ad' })
    ),
  ]),
  defineCard('Cardassian Protectorate', [mustCommand('event', 3, '[Car]')]),
];
