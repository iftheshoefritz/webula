import { bottomFromHand, shuffleDilemmaPile, draw } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Optimism', [
  // Optimism's first order of three: "Order - Place a card from hand on the bottom of your deck."
  ordered({
    text: 'Place a card from hand on the bottom of your deck.',
    cost: [],
    steps: [bottomFromHand(1)],
  }),
  // Its second: "Order - Shuffle your dilemma pile." (#2553) No cost. The pile is the player's own, so not in a bot game
  // (`needsOwnDilemmaPile`), where the table's dilemma pile is the bot's.
  ordered({
    text: 'Shuffle your dilemma pile.',
    cost: [],
    steps: [shuffleDilemmaPile()],
    needsOwnDilemmaPile: true,
  }),
  // Its third: "Order - Discard a card from hand that has the same title as a unique card you command to draw a card."
  // (#2553) The cost is the discard of one card of the hand of the card title of a unique card the player commands
  // (`sameTitleAsCommandedUnique`), so the order is not paid without one; the effect draws one card.
  ordered({
    text: 'Discard a card from hand that has the same title as a unique card you command to draw a card.',
    cost: [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          text: 'a card with the same title as a unique card you command',
          sameTitleAsCommandedUnique: true,
        },
      },
    ],
    steps: [draw(1)],
  }),
]);
