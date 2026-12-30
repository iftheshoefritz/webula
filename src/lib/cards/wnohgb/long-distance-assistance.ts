import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Long-Distance Assistance', [
  // An interrupt of the hand (#2598). The source is an unstopped personnel of an away team or crew at one of the
  // player's headquarters missions whose quadrant is not the attempted mission's (`commanded` `on` a headquarters in
  // another quadrant), its
  // skills as the table reads them, until the end of this mission attempt.
  usedInAttempt({
    text: 'When your personnel is facing a dilemma, he or she gains all skills on one of your personnel on a [HQ] mission in a different quadrant until the end of this mission attempt.',
    label: 'Gain skills',
    window: 'facingDilemma',
    source: 'hand',
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            {
              of: {
                kind: 'commanded',
                on: 'headquartersInOtherQuadrant',
                test: [{ types: ['personnel'] }],
                text: 'one of your personnel on a [HQ] mission in a different quadrant',
              },
              take: { all: ['skills'] },
            },
          ],
        },
        until: 'attempt',
      },
    ],
  }),
]);
