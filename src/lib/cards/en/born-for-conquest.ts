import { defineCard } from '../model';
import { beginCombat } from '../../effectSteps';
import { ordered } from '../effectAbilities';

// Born for Conquest (#2652): the verb begin combat, as Brutal Struggle's, with a score. "randomly kill an opponent's
// personnel involved": the opponent's personnel are not on the table (#2242), so on a win the log and the panel tell
// the player to kill one by hand. Every involved personnel is then stopped (Other Important Rules › Combat, p. 14).
export default defineCard('Born for Conquest', [
  // "Plays in your core."
  ordered({
    text: "Destroy this event to begin combat involving your [Kli] Officer personnel. If you win, score 10 points and randomly kill an opponent's personnel involved.",
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [
      beginCombat(
        '[Kli] Officer personnel',
        [{ types: ['personnel'], affiliations: ['klingon'], skills: ['officer'] }],
        [{ kind: 'score', points: 10 }],
        { byHand: "randomly kill an opponent's personnel involved" },
      ),
    ],
  }),
]);
