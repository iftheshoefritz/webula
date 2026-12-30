import { defineCard } from '../model';
import { costAction } from '../costAbilities';

export default defineCard('U.S.S. Defiant Repurposed Warship', [
  // "When you play this ship, if each of your non-headquarters missions is a [GQ] mission, you may spend 5
  // additional counters this turn." The card data marks a [GQ] mission by its quadrant, "G". An empty slot
  // does not count, and a table with no non-headquarters mission meets the text.
  costAction(
    'When you play this ship, if each of your non-headquarters missions is a [GQ] mission, you may spend 5 additional counters this turn.',
    {
      label: 'U.S.S. Defiant',
      family: 'limit',
      playCost: (play, facts) =>
        (facts.missions ?? []).every((m) => m.type === '' || m.type === 'h' || m.quadrant === 'g')
          ? {
              cost: play.printed,
              reason: 'each of your non-headquarters missions is a [GQ] mission',
              choice: { label: 'Raise the limit: +5', limit: 5 },
            }
          : null,
    },
  ),
]);
