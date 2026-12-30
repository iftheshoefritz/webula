import { beginCombat } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { TO_YOUR_BRIG_BY_HAND } from './shared';

// Organ Harvesting and Culling Raid (#2654): the verb begin combat (Other Important Rules › Combat, pp. 13–14) and an
// engagement (› Engagements, p. 14), as Brutal Struggle's and BaH!'s. Organ Harvesting needs a group with at least three
// unstopped [Vid] personnel ("involving three of your [Vid] personnel") at a mission that is no headquarters; Culling
// Raid a staffed [Vid] ship there. "If you win, randomly select an opponent's personnel involved … to be placed in your
// brig": the opponent's personnel and completed missions are not on the table (#2242), and nothing places an
// opponent's card in the player's brig (#1758), so on a win the log and the panel tell the player to do it by hand.
// Every involved personnel, and the ship, are then stopped.
export default defineCard('Organ Harvesting', [
  // "Plays in your core."
  ordered({
    text: `Destroy this event to begin combat involving three of your [Vid] personnel. If you win, ${TO_YOUR_BRIG_BY_HAND}.`,
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [
      beginCombat('three of your [Vid] personnel', [{ types: ['personnel'], affiliations: ['vidiian'] }], [], {
        count: 3,
        byHand: TO_YOUR_BRIG_BY_HAND,
      }),
    ],
  }),
]);
