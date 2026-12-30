import { beginCombat } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Just Like Old Times', [
  // "Plays in your core." The verb begin combat (#2649, Rulebook › Other Important Rules › Combat, pp. 13–14): the cost
  // destroys this event; the player picks a group with a Bajoran Resistance personnel at a non-headquarters mission,
  // enters the opponent's total, and on a win scores 15 points, no "may". Every involved personnel is then stopped.
  ordered({
    text: 'Destroy this event to begin combat involving your Bajoran Resistance personnel. If you win, score 15 points.',
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [
      beginCombat(
        'Bajoran Resistance personnel',
        [{ types: ['personnel'], keywords: ['bajoran resistance'] }],
        [{ kind: 'score', points: 15 }],
      ),
    ],
  }),
]);
