import { shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { boughtByCost } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Areel Shaw', [
  costAction(
    'You may play this personnel at cost +2 to examine a number of cards from the top of your deck equal to the number of [TOS] personnel you command who have Honor or Officer.',
    mayCostModel(2, 'Examine your deck'),
  ),
  boughtByCost('Take one of those cards into hand and shuffle the rest into your deck.', {
    steps: [
      {
        kind: 'examine',
        count: 0,
        countOf: {
          kind: 'personnelYouCommand',
          test: [
            { types: ['personnel'], icons: ['[tos]'], skills: ['honor'] },
            { types: ['personnel'], icons: ['[tos]'], skills: ['officer'] },
          ],
        },
        take: { kind: 'fixed', count: 1 },
        mustTake: true,
        rest: 'shuffled',
      },
      shuffle(),
    ],
    text: 'Examine as many cards from the top of your deck as the [TOS] personnel you command who have Honor or Officer. Take one of those cards into hand and shuffle the rest into your deck.',
  }),
]);
