import { unstop } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Andro', [
  // (#3052) Both steps before "to" are the cost, paid in their order: the whole two cards or not at all, "You cannot play
  // these cards unless you pay all of their costs" (Play and Draw Cards › Paying Costs, p. 8). "Present" reads the away
  // team or crew he was in when his cost took him out of play, which the payment records (`leftPresent`). [AU] and [TNG]
  // are icons, both needed.
  ordered(
    {
      text: "Discard the top two cards of your deck and place this personnel on top of his owner's deck to unstop up to two of your stopped [AU][TNG] personnel present who each has a cost of 3 or more.",
      cost: [
        { kind: 'discard', of: { kind: 'drawDeckTop', count: 2 } },
        { kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckTop' } },
      ],
      steps: [
        unstop(
          2,
          'of your stopped [AU][TNG] personnel present who each has a cost of 3 or more',
          [{ types: ['personnel'], allIcons: ['[au]', '[tng]'], costAtLeast: 3 }],
          { present: true },
        ),
      ],
    },
    "Order  Discard the top two cards of your deck and place this personnel on top of his owner's deck to unstop up to two of your stopped [AU][TNG] personnel present who each has a cost of 3 or more.",
  ),
]);
