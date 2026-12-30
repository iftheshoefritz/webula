import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('The Sirah The Storyteller', [
  // (#2970, 10a-3 of #2842) A "While … facing a dilemma" action of his own. The cost stops him, so he takes no part in
  // the rest of the attempt; the change goes to each other unstopped [Baj] personnel of the attempting group
  // (`involved`, `another`), until the end of the dilemma.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may stop him to make each of your other [Baj] personnel present attributes +3 until the end of that dilemma.',
    label: 'Each other [Baj] attributes +3',
    window: 'facingDilemma',
    who: [{ types: ['personnel'], affiliations: ['bajoran'] }],
    cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
    steps: [{ kind: 'modify', target: 'involved', another: true, changes: PERSONNEL_PLUS(3) }],
  }),
]);
