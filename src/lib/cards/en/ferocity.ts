import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { wonInvolving } from '../../triggers/titles/combat';
import { triggered } from '../actionAbilities';

const FEROCITY =
  "When you win combat or an engagement involving your [Kli] personnel, you may destroy this event to randomly kill an opponent's personnel involved.";

const FEROCITY_WIN = wonInvolving({ count: 1, test: [{ types: ['personnel'], affiliations: ['klingon'] }] });

// Ferocity (#2735): a "may" row of the core at the result of combat and of an engagement, after the shape of Call to
// Arms. "The player with the higher total is the winner. If the totals are tied, there is no winner." (Other Important
// Rules › Combat and Engagements, p. 14.) The involved personnel of an engagement are those aboard its ships. The
// destroy is the use's cost; "randomly kill an opponent's personnel involved" acts on the opponent's personnel, who
// are not on the table (#2242), so the use's log tells the player to do it by hand (`byHand`).
export default defineCard('Ferocity', [
  // "Plays in your core."
  ...(['combat', 'engagement'] as const).map((what) =>
    triggered(
      { when: `${what}.result` },
      triggerRow(FEROCITY, 'core', { kind: `${what}Result`, where: FEROCITY_WIN }, [], {
        may: true,
        useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
        byHand: "randomly kill an opponent's personnel involved",
      }),
    ),
  ),
]);
