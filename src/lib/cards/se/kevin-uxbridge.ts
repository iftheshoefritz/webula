import { destroyEvent, losePoints } from '../../effectSteps';
import { toPlay } from '../../modifiers/builders';
import { scoreAtLeast } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// Kevin Uxbridge's play requirement (#2638): the player's score.
const KEVIN_UXBRIDGE_REQUIREMENT = scoreAtLeast(5, { text: 'you must have 5 or more points' });

export default defineCard('Kevin Uxbridge', [
  // (#2638) "To play this interrupt, you must have 5 or more points. Order - Destroy an event. Lose 5 points." The play
  // requirement is a PLAYED row: the rule check warns on a play without it, and the order shows it as its condition.
  // The order is used from the hand, and its use plays the interrupt (Rulebook v4, 2. Execute Orders, p. 10). "Lose 5
  // points" follows the destroy with no "to", so it is an effect, not a cost; with no event in play the destroy has no
  // effect and the points are still lost (Glossary › actions › Effects, p. 15). The AC printing shares the title.
  modifier('To play this interrupt, you must have 5 or more points.', PLAYED, toPlay(KEVIN_UXBRIDGE_REQUIREMENT)),
  ordered({
    text: 'Destroy an event. Lose 5 points.',
    cost: [],
    condition: { kind: 'table', ...KEVIN_UXBRIDGE_REQUIREMENT },
    steps: [destroyEvent(), losePoints(5)],
  }),
]);
