import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Sobi Felicium Dealer', [
  // "… You may take one card into hand for each different Commodity in your core, then place the remaining cards …"
  whenPlayed(
    'When you play this personnel, you may examine the top four cards of your deck. You may take one card into hand for each different Commodity in your core, then place the remaining cards on the bottom of your deck in any order.',
    {
      steps: [
        {
          kind: 'examine',
          count: 4,
          take: { kind: 'differentCoreKeyword', keyword: 'commodity' },
          mustTake: false,
          rest: 'bottomOrdered',
          may: true,
        },
      ],
      text: 'You may examine the top four cards of your deck. You may take one card into hand for each different Commodity in your core, then place the remaining cards on the bottom of your deck in any order.',
    },
  ),
]);
