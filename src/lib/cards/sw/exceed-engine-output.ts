import { rowAt } from '../../modifiers/builders';
import { each } from '../../modifiers/model';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

export default defineCard('Exceed Engine Output', [
  // (#2559) "Order - Move your ship with your Engineer aboard to a space mission, then place this event on that ship."
  // The player picks the ship and the space mission; the move is a place to the ship row, which uses no Range (Execute
  // Orders › Move a Ship, p. 10, on `ShipRowTo`). The event then goes on that ship, where the Damage row below applies.
  // With no such ship, or no other space mission to go to, the order has no effect and the event stays in the core.
  ordered({
    text: 'Move your ship with your Engineer aboard to a space mission, then place this event on that ship.',
    cost: [],
    steps: [
      {
        kind: 'place',
        of: { kind: 'yourShip', crewTest: [{ types: ['personnel'], skills: ['engineer'] }], text: 'your ship with your Engineer aboard' },
        to: { kind: 'shipRow', atText: 'a space mission', at: { missionType: 'space' } },
      },
      { kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'onPlacedShip' } },
    ],
  }),
  // While it is placed on the ship.
  modifier('Damage - This ship is Weapons -2 and Shields -2.', ALWAYS, rowAt('placedOnShip', 'itsShip', each(['weapons', 'shields'], -2))),
]);
