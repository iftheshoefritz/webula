import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard("Chang Gorkon's Chief of Staff", [
  // (#2984, 11b-2 of #2789) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
  // attempting missions, 3.h, p. 17). "Have him lose 2 Treachery to …" is the cost (Glossary › actions, p. 15): a loss
  // of a specific amount, a reduction (Glossary › modifications, 3, p. 18), offered only while he has 2 Treachery on
  // the table, so a second use needs 2 more. The loss and the gains both last "until the end of this turn". Diplomacy
  // and Law are two named skills, with no pick.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may have him lose 2 Treachery to make him gain Diplomacy and Law until the end of this turn.',
    label: 'Gain Diplomacy and Law',
    window: 'facingDilemma',
    cost: [{ kind: 'lose', skill: 'Treachery', level: 2 }],
    steps: [
      { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Diplomacy' }, until: 'turn' },
      { kind: 'gain', target: 'self', of: { kind: 'namedSkill', skill: 'Law' }, until: 'turn' },
    ],
  }),
]);
