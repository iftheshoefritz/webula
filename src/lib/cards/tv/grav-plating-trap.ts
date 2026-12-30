import { destroyEvent } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Grav-Plating Trap', [
  // Only the Order clause (#2403). Its "When an event or interrupt is played, … prevent that event or interrupt" waits
  // for an opponent who plays (#1758, #2440); the table prevents a play since #2592 and #2057. An interrupt's order is used from the hand: its
  // use plays it (Rulebook v4, 2. Execute Orders, p. 10). The cost destroys one of the player's equipment in play.
  ordered({
    text: 'Destroy one of your non-Hand Weapon equipment to destroy an event.',
    cost: [
      {
        kind: 'destroy',
        of: {
          kind: 'commanded',
          test: [{ types: ['equipment'], notKeywords: ['hand weapon'] }],
          text: 'one of your non-Hand Weapon equipment',
        },
      },
    ],
    steps: [destroyEvent()],
  }),
]);
