import { download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Fourth Neonatal Drone', [
  // (#2876) The total of the picked events' printed costs is read against the hand when the stage runs (`pick`), as
  // Third Neonatal Drone's bound.
  whenPlayed(
    'When you play this personnel, you may download up to two events with a total cost less than or equal to the number of cards in your hand.',
    {
      steps: [
        {
          ...download(2, 'up to two events with a total cost less than or equal to the number of cards in your hand', [
            { types: ['event'] },
          ]),
          pick: { totalCostAtMostCardsInHand: true },
        },
        shuffle(),
      ],
      text: 'You may download up to two events with a total cost less than or equal to the number of cards in your hand.',
    },
  ),
]);
