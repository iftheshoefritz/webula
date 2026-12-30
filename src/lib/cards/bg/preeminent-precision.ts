import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

export default defineCard('Preeminent Precision', [
  mustCommand('event', 3, '[SF]'),
  // (#2557) The cost stops an [SF] Engineer aboard a ship, and records that ship; the change is Range +2 on it, kept
  // until `nextTurn` (the table's `turnTimed`), so its remaining Range rises by 2 for this turn.
  ordered({
    text: 'Stop your [SF] Engineer aboard your ship to make that ship Range +2 until the end of this turn.',
    cost: [
      {
        kind: 'stop',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], affiliations: ['starfleet'], skills: ['engineer'] }],
          text: 'your [SF] Engineer aboard your ship',
          aboardShip: true,
        },
      },
    ],
    steps: [
      { kind: 'modify', of: { kind: 'costShip' }, changes: { range: 2 }, text: 'make that ship Range +2 until the end of this turn' },
    ],
  }),
]);
