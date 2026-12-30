import { defineCard } from '../model';
import { costAction } from '../costAbilities';

export default defineCard('Tricia Jenkins Relaxed Pilot', [
  // "When you play this personnel, you may spend an additional 5 counters this turn." A "may": the
  // printed cost, and the choice of +5 to this turn's limit. The opponent's points are not on this table.
  costAction('When you play this personnel, you may spend an additional 5 counters this turn.', {
    label: 'Tricia Jenkins',
    family: 'limit',
    playCost: (play) => ({
      cost: play.printed,
      reason: 'you may spend 5 more counters this turn',
      choice: { label: 'Raise the limit: +5', limit: 5 },
    }),
  }),
]);
