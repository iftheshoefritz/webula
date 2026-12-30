import { beginCombat } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

// Brutal Struggle and Let Honor Guide You (#2676): the verb begin combat, as Just Like Old Times. "If you win, randomly
// kill an opponent's personnel involved": the opponent's personnel are not on the table (#2242), so on a win the log
// and the panel tell the player to kill one by hand. Every involved personnel is then stopped (Combat, p. 14).
export default defineCard('Brutal Struggle', [
  // "Plays in your core."
  ordered({
    text: "Destroy this event to begin combat involving your Leadership personnel. If you win, randomly kill an opponent's personnel involved.",
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [
      beginCombat('Leadership personnel', [{ types: ['personnel'], skills: ['leadership'] }], [], {
        byHand: "randomly kill an opponent's personnel involved",
      }),
    ],
  }),
]);
