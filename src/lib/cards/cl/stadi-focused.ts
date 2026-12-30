import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Stadi Focused', [
  // (#2902) The player picks one of their [Voy] ships; Range +2 until `nextTurn` (Execute Orders › Move a Ship, p. 10, on
  // Range). A "may": its Skip changes no ship. With no [Voy] ship the step changes none.
  whenPlayed('When you play this personnel, you may make your [Voy] ship Range +2 until the end of the turn.', {
    steps: [
      {
        kind: 'modify',
        of: { kind: 'yourShip', test: [{ types: ['ship'], icons: ['[voy]'] }], text: 'your [Voy] ship' },
        changes: { range: 2 },
        text: 'make your [Voy] ship Range +2 until the end of the turn',
        may: true,
      },
    ],
    text: 'You may make your [Voy] ship Range +2 until the end of the turn.',
  }),
]);
