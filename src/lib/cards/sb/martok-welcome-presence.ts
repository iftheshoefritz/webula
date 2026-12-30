import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Martok Welcome Presence', [
  // (#2914) The Promise's copy, on himself: all skills, at their levels, and the three attributes of a [DS9] personnel
  // of the discard pile, read on its printed card, until the end of that dilemma. The discard of an interrupt of the
  // hand is the cost, what comes before "to" (Glossary › actions, p. 15); once each turn (`ONCE_EACH_TURN`).
  usedInAttempt({
    text: 'When this personnel is facing a dilemma, you may discard an interrupt from hand to make him gain all skills and attributes on a [DS9] personnel in your discard pile until the end of that dilemma. You may do this only once each turn.',
    label: 'Gain skills and attributes',
    window: 'facingDilemma',
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['interrupt'] }], text: 'an interrupt' } }],
    steps: [
      {
        kind: 'gain',
        target: 'self',
        of: {
          kind: 'copy',
          from: [
            {
              of: { kind: 'discardPile', test: [{ types: ['personnel'], icons: ['[ds9]'] }], text: 'a [DS9] personnel' },
              take: { all: ['skills', 'attributes'] },
            },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
