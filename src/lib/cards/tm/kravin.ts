import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Kravin', [
  // (#2969, 10a-2 of #2842) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
  // attempting missions, 3.h, p. 17). The cost is the discard of any card from hand, what comes before "to" (Glossary ›
  // actions, p. 15). The change lasts "until the end of that dilemma", the end of the row's window.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may discard a card from hand to make him attributes +1 until the end of that dilemma. You may do this only once each turn.',
    label: 'Attributes +1',
    window: 'facingDilemma',
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1) }],
  }),
]);
