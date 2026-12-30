import { toPlay } from '../../modifiers/builders';
import { type Condition, shipWithAboard } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// Quantum Slipstream Drive's play requirement (#2624): a ship of the player's with an Engineer personnel in its crew.
const ENGINEER_SHIP: Condition = shipWithAboard({ skill: 'engineer' }, 'a ship with your Engineer personnel aboard');

export default defineCard('Quantum Slipstream Drive', [
  // The play requirement (#2624): the rule check warns on a play without it, and the order shows it as its condition.
  modifier('To play this interrupt, you must command a ship with your Engineer personnel aboard.', PLAYED, toPlay(ENGINEER_SHIP)),
  // An interrupt's order, used from the hand, which plays it (Execute Orders, p. 10). "That ship" is the ship of the
  // play requirement: the player picks one of their ships with an Engineer aboard. Range +4 until `nextTurn`, as Full
  // Throttle's (Execute Orders › Move a Ship, p. 10).
  ordered({
    text: 'That ship is Range +4 until the end of this turn.',
    cost: [],
    condition: { kind: 'table', ...ENGINEER_SHIP },
    steps: [
      {
        kind: 'modify',
        of: { kind: 'yourShip', crewTest: [{ types: ['personnel'], skills: ['engineer'] }], text: 'your ship with your Engineer aboard' },
        changes: { range: 4 },
        text: 'that ship is Range +4 until the end of this turn',
      },
    ],
  }),
]);
