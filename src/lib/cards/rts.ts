// The card definitions of RTS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, shipAttributes, weaponsAndShields, when } from '../modifiers/builders';
import { counted } from '../modifiers/model';
import { crewPersonnel, hasAffiliation, hasIcon, isPersonnel, printedOf } from '../modifiers/words';
import { missions as viewMissions } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand, WHILE } from './modifierAbilities';

const points = (mission: { card: { row?: any } | null }) => Number(mission.card?.row?.points) || 0;

export const RTS: CardDefinition[] = [
  defineCard('Nador Curious Commander', [
    // Nador, an [AU] personnel, is +1 himself.
    modifier(
      'While you have completed a mission worth 40 or more points, each [AU] personnel present is attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(when(({ view, target }) => isPersonnel(target) && hasIcon(target, 'au') && viewMissions(view, { completed: true }).some((m) => points(m) >= 40), 1))
      )
    ),
  ]),
  defineCard('Bird-of-Prey', [
    modifier(
      'This ship is Range +1 for each [Rom] personnel aboard who has a cost of 4 or more (Limit +3). This ship is Weapons +1 and Shields +1 for each [Pa][Rom] personnel aboard (Limit +3).',
      ALWAYS,
      rowAt('self', 'self', {
        range: counted(({ source }) => crewPersonnel(source).filter((p) => hasAffiliation(p, 'romulan') && printedOf(p, 'cost') >= 4).length, 1, 3),
        ...weaponsAndShields(counted(({ source }) => crewPersonnel(source).filter((p) => hasIcon(p, 'pa') && hasAffiliation(p, 'romulan')).length, 1, 3)),
      })
    ),
  ]),
  defineCard('A. G. Robinson Prototype Captain', [
    modifier(
      'Each of your [SF] ships is attributes +1.',
      ALWAYS,
      rowAt('commanded', 'shipsOnRows', shipAttributes(({ target }) => (hasAffiliation(target, 'starfleet') ? 1 : 0)))
    ),
  ]),
  defineCard('Coordinated Counterattack', [mustCommand('event', 6, '[TOS]')]),
  defineCard('Defensive Upgrades', [mustCommand('event', 6, '[DS9]')]),
  defineCard('Noble Intentions', [mustCommand('event', 6, '[SF]')]),
];
