import { defineCard } from '../model';
import { exchangeThisWithDiscard, removeThisFromGame } from '../../effectSteps';
import { ordered } from '../effectAbilities';

export default defineCard('Borum Selfless Hero', [
  // (#3043) The exchange puts him in the discard pile and the picked personnel in his place, "any effects that were
  // about to happen to the original card are transferred to the replacement" (Glossary › exchange, p. 17). Then he
  // leaves the game from the discard pile. With no such personnel there, the rest still happens: "you must perform as
  // much as you can and ignore the rest" (Glossary › actions › Effects, p. 15).
  ordered({
    text: 'Exchange this personnel with a [Baj] Leadership personnel in your discard pile, then remove this personnel from the game.',
    cost: [],
    steps: [
      exchangeThisWithDiscard('a [Baj] Leadership personnel', [
        { types: ['personnel'], affiliations: ['bajoran'], skills: ['leadership'] },
      ]),
      removeThisFromGame(),
    ],
  }),
]);
