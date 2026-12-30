import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Lenara Kahn Wormhole Theorist', [
  // "… you may examine the top four cards of your deck. You may reveal one event and take it into hand. …"
  whenPlayed(
    'When you play this personnel, you may examine the top four cards of your deck. You may reveal one event and take it into hand. Place the remaining cards on the bottom of your deck in any order.',
    {
      steps: [
        {
          kind: 'examine',
          count: 4,
          take: { kind: 'fixed', count: 1 },
          mustTake: false,
          test: [{ types: ['event'] }],
          testText: 'an event',
          rest: 'bottomOrdered',
          may: true,
        },
      ],
      text: 'You may examine the top four cards of your deck. You may reveal one event and take it into hand. Place the remaining cards on the bottom of your deck in any order.',
    },
  ),
]);
