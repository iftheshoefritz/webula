import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Gannet Brooks Undercover Operative', [
  // (#3016) A row of her own, offered for the whole attempt: "(When/While) . . . is attempting a mission" triggers may
  // be used until the end of the mission attempt (Glossary › attempting missions, p. 16). The discard before "to" is
  // the cost (Glossary › actions, p. 15), of a [SF] personnel, an affiliation (#2739). The gain is one skill of the
  // discarded card's, read on its printed card (`costCard`) once the cost is paid (`deferredGain`), as Discreet
  // Inquiry's; no limit, each use costs a card.
  usedInAttempt({
    text: "While this personnel is attempting a mission, you may discard a [SF] personnel from hand to give her one of the discarded personnel's skills until the end of that mission attempt.",
    label: 'Gain a skill',
    cost: [
      {
        kind: 'discard',
        of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], affiliations: ['starfleet'] }], text: 'a [SF] personnel' },
      },
    ],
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
