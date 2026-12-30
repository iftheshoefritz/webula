import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Elim Garak Agent of the Obsidian Order', [
  // (#3016) Gannet Brooks Undercover Operative's row, with a personnel of any affiliation: offered for the whole attempt
  // (Glossary › attempting missions, p. 16), the discard the cost (Glossary › actions, p. 15), and the gain one skill
  // of the discarded card's printed card, picked once the cost is paid (`deferredGain`).
  usedInAttempt({
    text: "While this personnel is attempting a mission, you may discard a personnel from hand to give him one of the discarded personnel's skills until the end of that mission attempt.",
    label: 'Gain a skill',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'] }], text: 'a personnel' } }],
    steps: [
      {
        kind: 'gain',
        target: 'self',
        of: { kind: 'copy', from: [{ of: { kind: 'costCard', text: 'the discarded personnel' }, take: { one: 'skill' } }] },
        until: 'attempt',
      },
    ],
  }),
]);
