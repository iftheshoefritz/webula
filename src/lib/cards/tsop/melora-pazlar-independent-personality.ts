import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Melora Pazlar Independent Personality', [
  // (#2985, 11b-3 of #2789) A "While … facing a dilemma" action (Glossary › attempting missions, 3.h, p. 17); the lost
  // points are the cost. "Choose one" is one pick of both copies: a pair of different skills of one personnel present,
  // or one of his or her attributes. A copy never reads the target, so the personnel present is another than her.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may lose 5 points to choose one: make her gain two different skills on a personnel present; or make her gain an attribute on a personnel present. This effect lasts until the end of this turn. You may do this only once each turn.',
    label: 'Gain two skills or an attribute',
    window: 'facingDilemma',
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'score', points: -5 }],
    steps: [
      {
        kind: 'gain',
        target: 'self',
        of: {
          kind: 'oneOf',
          of: [
            {
              kind: 'copy',
              from: [
                {
                  of: { kind: 'present', test: [{ types: ['personnel'] }], text: 'a personnel present' },
                  take: { different: 'skill', count: 2 },
                },
              ],
            },
            {
              kind: 'copy',
              from: [
                { of: { kind: 'present', test: [{ types: ['personnel'] }], text: 'a personnel present' }, take: { one: 'attribute' } },
              ],
            },
          ],
        },
        until: 'turn',
      },
    ],
  }),
]);
