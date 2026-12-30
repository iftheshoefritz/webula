import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Razka Karn Scavenger', [
  // (#2984, 11b-2 of #2789) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
  // attempting missions, 3.h, p. 17); "discard an event from hand" is the cost (Glossary › actions, p. 15). The value
  // is a copy of the discard pile's [Baj] personnel, the player's pick, that replaces his Integrity (`replace`): his
  // other changes stay on top of it (Glossary › modifications, 2, p. 18). With none there, no offer. It ends with the
  // dilemma, the default of the window.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may discard an event from hand to replace his Integrity with the Integrity of a [Baj] personnel in your discard pile until the end of that dilemma.',
    label: 'Replace his Integrity',
    window: 'facingDilemma',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'] }], text: 'an event' } }],
    steps: [
      {
        kind: 'gain',
        target: 'self',
        of: {
          kind: 'copy',
          from: [
            {
              of: { kind: 'discardPile', test: [{ types: ['personnel'], affiliations: ['bajoran'] }], text: 'a [Baj] personnel' },
              take: { replace: 'integrity' },
            },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
