import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Hidden Resource', [
  // (#2624) Its "When an opponent plays a ship" response waits for an opponent's play (#2440). An interrupt's order,
  // used from the hand, which plays it (Execute Orders, p. 10). The +5 goes to each [Baj] ship the player commands at
  // the use, each change keyed to its ship, so one played later gets none; it lasts until `nextTurn` (Execute Orders ›
  // Move a Ship, p. 10, on Range).
  ordered({
    text: 'Each of your [Baj] ships is Range +5 until the end of this turn.',
    cost: [],
    steps: [
      {
        kind: 'modify',
        of: { kind: 'commandedShips', test: [{ types: ['ship'], affiliations: ['bajoran'] }] },
        changes: { range: 5 },
        text: 'each of your [Baj] ships is Range +5 until the end of this turn',
      },
    ],
  }),
]);
