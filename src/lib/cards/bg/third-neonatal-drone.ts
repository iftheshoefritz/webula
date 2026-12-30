import { shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Third Neonatal Drone', [
  // (#2876) The hand is counted when the download's stage runs (`costAtMostCardsInHand`): the drone is in play by then,
  // so it is not counted. A download goes into the hand (Play and Draw Cards › Important Game Terms, p. 9).
  whenPlayed(
    'When you play this personnel, you may download a [Bor] personnel whose cost is less than or equal to the number of cards in your hand.',
    {
      steps: [
        {
          kind: 'download',
          of: {
            kind: 'test',
            test: [{ types: ['personnel'], affiliations: ['borg'] }],
            testText: 'a [Bor] personnel whose cost is less than or equal to the number of cards in your hand',
            costAtMostCardsInHand: true,
          },
          upTo: 1,
          to: { kind: 'hand' },
          may: true,
        },
        shuffle(),
      ],
      text: 'You may download a [Bor] personnel whose cost is less than or equal to the number of cards in your hand.',
    },
  ),
]);
