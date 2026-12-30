import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Ruk Old One Servitor', [
  // (#2902) Each unstopped Android the player commands when the step runs, Ruk among them when he is one: "A personnel
  // has attributes (Integrity, Cunning, and Strength)" (Types of Cards, p. 3). Each change lasts until `nextTurn`.
  whenPlayed('When you play this personnel, each Android you command is attributes +1 until the end of this turn.', {
    steps: [
      {
        kind: 'modify',
        of: { kind: 'commandedPersonnel', test: [{ types: ['personnel'], species: ['android'] }] },
        changes: { integrity: 1, cunning: 1, strength: 1 },
        text: 'each Android you command is attributes +1 until the end of this turn',
      },
    ],
    text: 'Each Android you command is attributes +1 until the end of this turn.',
  }),
]);
