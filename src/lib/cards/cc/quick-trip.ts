import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { beginDiscardKeepingAnyHand, flipDilemmaPile, shuffle } from '../../effectSteps';

export default defineCard('Quick Trip', [
  // An interrupt of three orders (#2640), each used from the hand in the orders segment, its use playing it (Rulebook
  // v4, 2. Execute Orders, p. 10: "This includes playing interrupts"). None has a cost.
  // The first: the turn moves to the Discard Excess Cards segment, and the hand limit is lifted until the end of the
  // turn, so no discard is asked for (Discard Excess Cards, p. 13: "If you have more than seven cards in your hand,
  // you must choose and discard cards until you have only seven. … Once you have done these things, your turn ends.").
  ordered({
    text: 'Begin your Discard Excess Cards segment (you may keep any number of cards in hand).',
    cost: [],
    steps: [beginDiscardKeepingAnyHand()],
  }),
  // The second: "a dilemma pile" is either player's, so it is offered in a bot game, where the table's pile is the
  // bot's, and in a game of one player, where it is the player's own.
  ordered({ text: 'Flip a dilemma pile.', cost: [], steps: [flipDilemmaPile()] }),
  // The third: "any player's deck" is modelled for the player's own deck only. The bot has no deck (#2443).
  ordered({ text: "Shuffle any player's deck.", cost: [], steps: [shuffle()] }),
]);
