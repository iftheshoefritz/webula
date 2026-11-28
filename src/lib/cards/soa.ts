// The card definitions of SOA, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, shipAttributes, weaponsAndShields } from '../modifiers/builders';
import type { AmountContext } from '../modifiers/model';
import { commanded, hasIcon, hasWord, isPersonnel, isShip } from '../modifiers/words';
import { commandsKeywordCard, ships } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, WHILE } from './modifierAbilities';

// A [TN] ship on a ship row, and a [TN] personnel the player commands (Dark Dissension).
const tnShip = ({ view, target }: AmountContext) => hasIcon(target, 'tn') && isShip(target) && ships(view).some((s) => s.id === target.id);
const tnPersonnel = ({ view, target }: AmountContext) => hasIcon(target, 'tn') && isPersonnel(target) && commanded(view, target);

// "While you command a Maneuver event" (I.K.S. Chontay).
const MANEUVER_EVENT = commandsKeywordCard({ keyword: 'maneuver', type: 'event' });

export const SOA: CardDefinition[] = [
  defineCard('Dark Dissension', [
    modifier(
      'Plays in your core. Your [TN] ships are each Weapons +1 and Shields -1. Your [TN] personnel are each Integrity -1 and Cunning +1.',
      ALWAYS,
      rowAt('core', 'any', {
        weapons: (c) => (tnShip(c) ? 1 : 0),
        shields: (c) => (tnShip(c) ? -1 : 0),
        integrity: (c) => (tnPersonnel(c) ? -1 : 0),
        cunning: (c) => (tnPersonnel(c) ? 1 : 0),
      })
    ),
  ]),
  defineCard('Geordi La Forge Resolute Presence', [
    // Read from the ship's class.
    modifier(
      'While this personnel is aboard your {Galaxy-class ship}, it is Weapons +2 and Shields +2.',
      WHILE,
      rowAt('aboard', 'itsShip', weaponsAndShields(({ target }) => (hasWord(target.row?.class, 'galaxy') ? 2 : 0)))
    ),
  ]),
  defineCard('I.K.S. Chontay On the Hunt', [
    // In the core or placed on a mission or a ship.
    modifier(
      'While you command a Maneuver event, this ship is attributes +1.',
      { while: MANEUVER_EVENT },
      rowAt('self', 'self', shipAttributes(1), { condition: MANEUVER_EVENT })
    ),
  ]),
];
