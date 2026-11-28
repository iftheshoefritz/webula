// The card definitions of R2, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, shipAttributes } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { crewPersonnel, hasSkill, speciesOf } from '../modifiers/words';
import type { TableView } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand } from './modifierAbilities';

// The personnel of the discard pile with the skill `skill`, a card removed from the game there too.
const discardedWith = ({ discard }: TableView, skill: string) => discard.filter((c) => c.type === 'personnel' && hasSkill(c, skill)).length;

export const R2: CardDefinition[] = [
  defineCard('Odo Curzon Odo', [
    modifier(
      'This personnel is Cunning +1 for each Diplomacy personnel in your discard pile (limit +4). This personnel is Strength +1 for each Security personnel in your discard pile (limit +4).',
      ALWAYS,
      rowAt('self', 'self', {
        cunning: counted(({ view }) => discardedWith(view, 'diplomacy'), 1, 4),
        strength: counted(({ view }) => discardedWith(view, 'security'), 1, 4),
      })
    ),
  ]),
  defineCard('Dominion Battleship', [
    // Each species once.
    modifier(
      "This ship is attributes +1 for each of these species you have aboard it: Changeling, Jem'Hadar, Vorta.",
      ALWAYS,
      rowAt(
        'self',
        'self',
        shipAttributes(({ source }) => ['changeling', "jem'hadar", 'vorta'].filter((species) => crewPersonnel(source).some((p) => speciesOf(p) === species)).length)
      )
    ),
  ]),
  defineCard('Quintessence', [mustCommand('event', 3, '[Bor]')]),
  defineCard('Disadvantage Into Advantage', [mustCommand('event', 3, '[TNG]')]),
  defineCard('Biogenic Weapon', [mustCommand('event', 2, '[Fed][Maq]')]),
];
