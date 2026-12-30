import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Orta Resistance Leader', [
  // (#2969, 10a-2 of #2842) A "While … facing a dilemma" action of his own, with Power Shift's change: "each Bajoran
  // Resistance personnel present" is each unstopped one of the attempting group, Orta too (`involved`), "If a card is
  // aboard a ship, it is present with any other personnel and equipment aboard the same ship" (Other Important Rules ›
  // Present, p. 13). The cost loses 5 points, refused with none to lose (Glossary › lose points, p. 17). The change
  // outlasts the attempt, to the end of the turn.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may lose 5 points to make each Bajoran Resistance personnel present attributes +1 until the end of this turn. You may do this only once each turn.',
    label: 'Each Bajoran Resistance attributes +1',
    window: 'facingDilemma',
    limit: ONCE_EACH_TURN,
    who: [{ types: ['personnel'], keywords: ['bajoran resistance'] }],
    cost: [{ kind: 'score', points: -5 }],
    steps: [{ kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1), until: 'turn' }],
  }),
]);
