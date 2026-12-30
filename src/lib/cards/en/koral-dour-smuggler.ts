import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Koral Dour Smuggler', [
  // (#2910) The played card itself: "A personnel has attributes (Integrity, Cunning, and Strength)" (Types of Cards,
  // p. 3). The change lasts until `nextTurn`. No "may".
  whenPlayed('When you play this personnel, he is attributes +2 until the end of this turn.', {
    steps: [
      {
        kind: 'modify',
        of: { kind: 'thisCard' },
        changes: { integrity: 2, cunning: 2, strength: 2 },
        text: 'this personnel is attributes +2 until the end of this turn',
      },
    ],
    text: 'He is attributes +2 until the end of this turn.',
  }),
]);
