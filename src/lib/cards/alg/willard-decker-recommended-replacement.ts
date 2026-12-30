import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Willard Decker Recommended Replacement', [
  costAction('You may play this personnel at cost -1 to ignore his next ability.', mayCostModel(-1, 'Ignore his next ability')),
  // (#2910) Not a "may": the player picks one [TOS] personnel of cost 4 or more they command, and Decker, a [TOS]
  // personnel of cost 4, is one, so with no other he returns himself. The play at cost -1 ignores this ability.
  whenPlayed("When you play this personnel, return your [TOS] personnel who has a cost of 4 or more to his or her owner's hand.", {
    steps: [
      {
        kind: 'return',
        of: {
          kind: 'commandedPersonnel',
          test: [{ types: ['personnel'], icons: ['[tos]'], costAtLeast: 4 }],
          testText: 'your [TOS] personnel who has a cost of 4 or more',
        },
      },
    ],
    text: "Return your [TOS] personnel who has a cost of 4 or more to his or her owner's hand.",
    ignoredByCostChoice: true,
  }),
]);
