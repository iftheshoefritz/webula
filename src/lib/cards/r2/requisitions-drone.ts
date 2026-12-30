import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Requisitions Drone', [
  // "When you play this personnel, you may examine the top four cards of your deck and take one into hand. Place
  // the remaining cards on the bottom of your deck in any order."
  whenPlayed(
    'When you play this personnel, you may examine the top four cards of your deck and take one into hand. Place the remaining cards on the bottom of your deck in any order.',
    {
      steps: [{ kind: 'examine', count: 4, take: { kind: 'fixed', count: 1 }, mustTake: true, rest: 'bottomOrdered', may: true }],
      text: 'You may examine the top four cards of your deck and take one into hand. Place the remaining cards on the bottom of your deck in any order.',
    },
  ),
]);
