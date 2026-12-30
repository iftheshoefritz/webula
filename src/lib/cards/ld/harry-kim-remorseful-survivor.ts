import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Harry Kim Remorseful Survivor', [
  // "… You may reveal an interrupt or a Temporal card and take it into hand. …"
  whenPlayed(
    'When you play this personnel, you may examine the top four cards of your deck. You may reveal an interrupt or a Temporal card and take it into hand. Place the remaining cards on the bottom of your deck in any order.',
    {
      steps: [
        {
          kind: 'examine',
          count: 4,
          take: { kind: 'fixed', count: 1 },
          mustTake: false,
          test: [{ types: ['interrupt'] }, { keywords: ['temporal'] }],
          testText: 'an interrupt or a Temporal card',
          rest: 'bottomOrdered',
          may: true,
        },
      ],
      text: 'You may examine the top four cards of your deck. You may reveal an interrupt or a Temporal card and take it into hand. Place the remaining cards on the bottom of your deck in any order.',
    },
  ),
]);
