// The card definitions of In, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { missions as viewMissions } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';

export const In: CardDefinition[] = [
  defineCard('Pi Off Course', [
    // A solo table has no opponent ship.
    modifier(
      'While an opponent does not command a ship at a Region: Neutral Zone mission, for each Region: Neutral Zone mission you command, this ship is Range +1 (limit +3).',
      WHILE,
      rowAt('self', 'self', {
        range: counted(({ view }) => viewMissions(view).filter((m) => String(m.card?.row?.keywords ?? '').toLowerCase().includes('region: neutral zone')).length, 1, 3),
      })
    ),
  ]),
];
