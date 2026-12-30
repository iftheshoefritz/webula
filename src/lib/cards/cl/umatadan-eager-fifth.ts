import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard("Umat'Adan Eager Fifth", [
  // (#2975) A "While" row of his own, with no limit: each use is its own, with its own cost. The cost returns one of
  // the player's unstopped Jem'Hadar of his away team or crew to the hand (`present`), never him: he is an Alpha, so
  // the test leaves him out. A change of a `facingDilemma` row ends with its dilemma. "A personnel has attributes
  // (Integrity, Cunning, and Strength)" (Types of Cards, p. 3).
  usedInAttempt({
    text: "While this personnel is facing a dilemma, return your non-Alpha Jem'Hadar present to its owner's hand to make this personnel attributes +2 until the end of that dilemma.",
    label: 'Attributes +2',
    window: 'facingDilemma',
    cost: [
      {
        kind: 'return',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], species: ["jem'hadar"], notKeywords: ['alpha'] }],
          text: "your non-Alpha Jem'Hadar present",
          present: true,
        },
      },
    ],
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }],
  }),
]);
