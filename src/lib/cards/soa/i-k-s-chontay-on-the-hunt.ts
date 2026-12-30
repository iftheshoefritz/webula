import { rowAt, shipAttributes, when } from '../../modifiers/builders';
import { isShip, inEngagement } from '../../modifiers/words';
import { commandsKeywordCard } from '../../tableView';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

// "While you command a Maneuver event" (I.K.S. Chontay).
const MANEUVER_EVENT = commandsKeywordCard({ keyword: 'maneuver', type: 'event' });

export default defineCard('I.K.S. Chontay On the Hunt', [
  // In the core or placed on a mission or a ship.
  modifier(
    'While you command a Maneuver event, this ship is attributes +1.',
    { while: MANEUVER_EVENT },
    rowAt('self', 'self', shipAttributes(1), { condition: MANEUVER_EVENT }),
  ),
  // (#3067) While the ship is one of those an engagement in progress involves (`inEngagement`), from its begin to its
  // end (Other Important Rules › Engagements, p. 14), so the player's total, "the WEAPONS of all your ships involved",
  // reads it (`engagementTotalOf`). A combat is not an engagement. The row of the clause before changes Weapons from
  // `self`, and a title has one such row, so this one is of its ship row, to itself alone.
  modifier(
    'While this ship is in an engagement, it is Weapons +1.',
    WHILE,
    rowAt('shipRow', 'any', {
      weapons: when(({ view, source, target }) => target.id === source.id && isShip(target) && inEngagement(view, target), 1),
    }),
  ),
]);
