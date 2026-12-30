import { destroyThis } from '../../effectSteps';
import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';
import { costRule } from '../costAbilities';

export default defineCard('At What Cost?', [
  // "Lose 5 points to spend 7 additional counters this turn. Destroy this event." The printed cost, and the
  // choice of +7. The points stay by hand (#2543). Types of Cards › Event, p. 4: "Some events instruct you to
  // destroy them (place them in your discard pile) after you play them."
  costRule('Lose 5 points to spend 7 additional counters this turn.', {
    family: 'limit',
    playCost: (play) => ({
      cost: play.printed,
      reason: 'you may lose 5 points to spend 7 more counters this turn',
      choice: { label: 'Raise the limit: +7', limit: 7 },
    }),
  }),
  resolvedAs('Destroy this event.', [destroyThis()]),
]);
