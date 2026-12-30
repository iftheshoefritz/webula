import { beginCombat } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Let Honor Guide You', [
  // "Plays in your core."
  ordered({
    text: "Destroy this event to begin combat involving your [Kli] Honor personnel. If you win, randomly kill an opponent's personnel involved.",
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [
      beginCombat('[Kli] Honor personnel', [{ types: ['personnel'], affiliations: ['klingon'], keywords: ['honor'] }], [], {
        byHand: "randomly kill an opponent's personnel involved",
      }),
    ],
  }),
]);
