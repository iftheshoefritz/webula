import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('William T. Riker Exchange Officer', [
  // A copy of one skill of a Klingon of his away team or crew. "Klingon" is a species: "Affiliations are always
  // referred to by an icon. Any use of the actual word (Klingon, Romulan, etc.) is a reference to species." (Glossary ›
  // species, p. 19)
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may discard a card from hand to make him gain a skill from your Klingon present until the end of that mission attempt.',
    label: 'Gain a skill of a Klingon',
    window: 'facingDilemma',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [
      {
        kind: 'gain',
        target: 'self',
        of: {
          kind: 'copy',
          from: [
            {
              of: { kind: 'present', test: [{ types: ['personnel'], species: ['klingon'] }], text: 'your Klingon present' },
              take: { one: 'skill' },
            },
          ],
        },
        until: 'attempt',
      },
    ],
  }),
]);
