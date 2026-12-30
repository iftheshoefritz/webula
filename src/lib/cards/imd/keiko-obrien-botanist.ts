import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard("Keiko O'Brien Botanist", [
  // "… You may reveal a card that has a cost of 4 or more and take it into your hand. …"
  whenPlayed(
    'When you play this personnel, you may examine the top four cards of your deck. You may reveal a card that has a cost of 4 or more and take it into your hand. Place the remaining cards on the bottom of your deck in any order.',
    {
      steps: [
        {
          kind: 'examine',
          count: 4,
          take: { kind: 'fixed', count: 1 },
          mustTake: false,
          test: [{ costAtLeast: 4 }],
          testText: 'a card with a cost of 4 or more',
          rest: 'bottomOrdered',
          may: true,
        },
      ],
      text: 'You may examine the top four cards of your deck. You may reveal a card that has a cost of 4 or more and take it into your hand. Place the remaining cards on the bottom of your deck in any order.',
    },
  ),
]);
