import { shipWithAboard } from '../../tableView';
import { ordered } from '../effectAbilities';
import { defineCard } from '../model';

export default defineCard('Full Throttle', [
  // An interrupt's order (#2624), used from the hand: its use plays it ("This includes playing interrupts", Execute
  // Orders, p. 10). The player picks the ship among their ships whose crew holds its corresponding Commander (Glossary ›
  // Commander, p. 17); with none its condition shows as not met, and it changes no ship. Range +5 is kept until
  // `nextTurn` (`turnTimed`): "A portion of a ship's Range is used each time you move it, and this Range is not restored
  // until the end of your turn" (Execute Orders › Move a Ship, p. 10), so its remaining Range rises by 5 for this turn.
  ordered({
    text: 'Choose your ship with its corresponding Commander aboard. That ship is Range +5 until the end of this turn.',
    cost: [],
    condition: { kind: 'table', ...shipWithAboard({ commander: true }, 'a ship with its corresponding Commander aboard') },
    steps: [
      {
        kind: 'modify',
        of: { kind: 'yourShip', commanderAboard: true, text: 'your ship with its corresponding Commander aboard' },
        changes: { range: 5 },
        text: 'that ship is Range +5 until the end of this turn',
      },
    ],
  }),
]);
