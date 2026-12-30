import { defineCard } from '../model';
import { completedMissions } from '../../tableView';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Honatta', [
  // An interrupt of the hand (#2398), a "While" one, so its offers stand at the same moments of the facing. Two gains,
  // picked in turn: all skills of a [Vid] Medical personnel present, as the table reads them; then, only while the
  // player commands no completed mission, a skill of the player's choice. Both last until the end of the attempt.
  usedInAttempt({
    text: 'While your non-Medical [Vid] personnel is facing a dilemma, he or she gains all skills on one of your [Vid] Medical personnel present and, if you do not command a completed mission, gains a skill of your choice. These effects last until the end of the mission attempt.',
    label: 'Gain skills',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ affiliations: ['vidiian'], notSkills: ['medical'] }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            {
              of: {
                kind: 'present',
                test: [{ affiliations: ['vidiian'], skills: ['medical'] }],
                text: 'a [Vid] Medical personnel present',
              },
              take: { all: ['skills'] },
            },
          ],
        },
        until: 'attempt',
      },
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: { kind: 'skill', exclude: [] },
        until: 'attempt',
        condition: completedMissions({ min: 0, max: 0, text: 'you do not command a completed mission' }),
      },
    ],
  }),
]);
