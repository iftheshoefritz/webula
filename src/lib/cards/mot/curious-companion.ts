import { fromDiscardToDeckBottom } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Curious Companion', [
  // Its "When a card an opponent owns returns any number of dilemmas …" response waits for a card an opponent owns
  // (#2443). The order (#2604), used from the hand, plays it (Rulebook v4, 2. Execute Orders, p. 10): the verb place,
  // one Temporal card of the discard pile to the bottom of the draw deck. The table has one owner, the player.
  ordered({
    text: "Place a Temporal card from your discard pile on the bottom of its owner's deck.",
    cost: [],
    steps: [fromDiscardToDeckBottom('a Temporal card', [{ keywords: ['temporal'] }])],
  }),
]);
