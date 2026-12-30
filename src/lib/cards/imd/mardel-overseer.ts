import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Mardel Overseer', [
  // A "While … facing a dilemma" action (#2085), offered as Security Drills is, on the revealed dilemma and between
  // its actions. His attributes rise by the printed cost of the personnel the cost discards, until the end of that
  // dilemma (`TimedChange.untilDilemma`), so the dilemma's later checks count them. The text sets no limit: each use
  // discards another personnel and adds its cost.
  usedInAttempt({
    text: "While this personnel is facing a dilemma, you may discard a personnel from hand to add his or her cost to this personnel's attributes until the end of that dilemma.",
    label: "Attributes + a personnel's cost",
    window: 'facingDilemma',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'] }], text: 'a personnel' } }],
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), by: 'discardedCost' }],
  }),
]);
