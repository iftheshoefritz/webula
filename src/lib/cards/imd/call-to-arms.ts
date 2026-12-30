import { defineCard } from '../model';
import { score } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { COST_4_OR_MORE } from '../../triggers/titles/turnStart';
import { triggered } from '../actionAbilities';
import { wonInvolving } from '../../triggers/titles/combat';

// Call to Arms (#2651): "When you win combat or an engagement involving two of your personnel who both have a cost of 4
// or more". "The player with the higher total is the winner. If the totals are tied, there is no winner." (Other
// Important Rules › Combat and Engagements, p. 14.) The personnel of an engagement are those aboard the involved ships,
// as the begin lists them (`engagementBegan`). One opener holds one timing event, so the clause is two abilities.
const CALL_TO_ARMS =
  'When you win combat or an engagement involving two of your personnel who both have a cost of 4 or more, score 10 points.';

const TWO_COST_4 = wonInvolving({ count: 2, test: COST_4_OR_MORE });

// "Plays in your core." A core row, not a "may": the score is no choice.
export default defineCard('Call to Arms', [
  triggered({ when: 'combat.result' }, triggerRow(CALL_TO_ARMS, 'core', { kind: 'combatResult', where: TWO_COST_4 }, [score(10)])),
  triggered({ when: 'engagement.result' }, triggerRow(CALL_TO_ARMS, 'core', { kind: 'engagementResult', where: TWO_COST_4 }, [score(10)])),
]);
