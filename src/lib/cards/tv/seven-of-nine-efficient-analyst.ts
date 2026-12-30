import { examineReplace, exchangeWithTop } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Seven of Nine Efficient Analyst', [
  // Seven's first order of two: "Order - Examine the top two cards of your deck. Replace those cards in any order."
  // (#2017) Nothing is taken; the cards go back on top in the player's order.
  ordered({
    text: 'Examine the top two cards of your deck. Replace those cards in any order.',
    cost: [],
    steps: [examineReplace(2, 'topOrdered')],
  }),
  // Her second order: "Order - Exchange a card in hand with the top card of your deck." (#2023) No cost; with an empty
  // hand or draw deck it runs with no effect.
  ordered({
    text: 'Exchange a card in hand with the top card of your deck.',
    cost: [],
    steps: [exchangeWithTop()],
  }),
]);
