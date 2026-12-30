import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Transwarp Conduit', [
  // (#2612) "Move your ship at {Grid 986} or {Unicomplex} to any mission. (No Range is required or used.)" Its text has
  // no "When", "While" or "Order -", the words that give an interrupt its timing (Play and Draw Cards, p. 8), so it is
  // an order of the hand, played in the Execute Orders segment as Coordinated Attack is. "Sometimes game text will
  // instruct you to move a ship. This movement requires that the ship be staffed, but neither requires adequate range
  // remaining nor does it use up a portion of the ship's remaining range." (2. Execute Orders › Order – Move a Ship,
  // p. 10) The move is a place to the ship row (`ShipRowTo`), so the ship's Range used stays as it was; a ship with a
  // personnel aboard is the staffed one. The player picks the ship and the mission, never the one it is at. With no
  // such ship, the interrupt has no effect. The clause is the whole text, with no "Order - " before it.
  ordered(
    {
      text: 'Move your ship at {Grid 986} or {Unicomplex} to any mission. (No Range is required or used.)',
      cost: [],
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'yourShip',
            crewTest: [{ types: ['personnel'] }],
            atMissionTitled: ['grid 986', 'unicomplex'],
            text: 'your ship at {Grid 986} or {Unicomplex}',
          },
          to: { kind: 'shipRow', atText: 'any mission' },
        },
      ],
    },
    'Move your ship at {Grid 986} or {Unicomplex} to any mission. (No Range is required or used.)',
  ),
]);
