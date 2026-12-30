import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('The Promise', [
  // An interrupt of the hand (#2398), one offer per [Kli] personnel facing the dilemma, at each moment of the facing as
  // Security Drills is offered: "Interrupts will indicate when they can be used by using the word "when" …" (Play and
  // Draw Cards, p. 8). The copy reads the printed card of the personnel in the discard pile, its skills at their levels
  // and its three attributes added to the target's, until the end of that dilemma (`TimedChange.untilDilemma`).
  usedInAttempt({
    text: 'When your [Kli] personnel is facing a dilemma, he or she gains all skills and attributes on a [Kli] personnel in your discard pile. This effect lasts until the end of that dilemma.',
    label: 'Gain skills and attributes',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ affiliations: ['klingon'] }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            {
              of: { kind: 'discardPile', test: [{ types: ['personnel'], affiliations: ['klingon'] }], text: 'a [Kli] personnel' },
              take: { all: ['skills', 'attributes'] },
            },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
