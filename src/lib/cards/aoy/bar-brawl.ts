import { defineCard } from '../model';
import { beginCombat } from '../../effectSteps';
import { ordered } from '../effectAbilities';

// Bar Brawl (#2736): an interrupt's order, used from the hand, which plays it (Execute Orders, p. 10), on the verb begin
// combat (#2649, Rulebook › Other Important Rules › Combat, pp. 13–14). "Involving your three [Pa] Klingon personnel":
// a group with at least three unstopped [Pa] Klingons, since "The combat involves all of your unstopped personnel
// there" (p. 13), and the total counts every one of them, by printed cost. "When you are about to win, your opponent
// may prevent this combat …": the result asks the player whether the opponent prevents it (`preventable`); a prevented
// combat scores nothing, and the personnel go back to the hand, so the end stops no one.
export default defineCard('Bar Brawl', [
  ordered({
    text: "Begin combat involving your three [Pa] Klingon personnel, comparing total cost instead of Strength. When you are about to win, your opponent may prevent this combat and return each personnel involved to their owners' hands. If you win, score 10 points.",
    cost: [],
    steps: [
      beginCombat(
        '[Pa] Klingon personnel',
        [{ types: ['personnel'], icons: ['[pa]'], species: ['klingon'] }],
        [{ kind: 'score', points: 10 }],
        {
          count: 3,
          compare: 'cost',
          preventable: { text: "Your opponent may prevent this combat and return each personnel involved to their owners' hands." },
        },
      ),
    ],
  }),
]);
