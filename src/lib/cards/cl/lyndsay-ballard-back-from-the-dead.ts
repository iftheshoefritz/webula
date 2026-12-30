import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Lyndsay Ballard Back From the Dead', [
  // (#2841) Offered while she faces the last dilemma: the faced dilemma is the top card of the stack, so with none below
  // it (`facedDilemma.last`). The cost kills her, so the change goes to each other unstopped [Voy] personnel of the
  // attempting group ("present", Other Important Rules › Present, p. 13), until the end of the turn.
  usedInAttempt({
    text: "While this personnel is facing the last dilemma on your opponent's dilemma stack, you may kill her to make each [Voy] personnel present attributes +1 until the end of this turn.",
    label: 'Each [Voy] attributes +1',
    window: 'facingDilemma',
    facedDilemma: { last: true },
    who: [{ types: ['personnel'], icons: ['[voy]'] }],
    cost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
    steps: [{ kind: 'modify', target: 'involved', another: true, changes: PERSONNEL_PLUS(1), until: 'turn' }],
  }),
]);
