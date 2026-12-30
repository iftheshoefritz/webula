import { defineCard } from '../model';
import { immuneToDilemmas } from '../modifierAbilities';

export default defineCard('Data Battleship Officer', [
  // (#2824) The one present is another personnel, though he is a [TNG] personnel of cost 6 himself: a card "is present with
  // any other personnel" (Other Important Rules › Present, p. 13).
  immuneToDilemmas('While your [TNG] personnel who has a cost of 4 or more is present, this personnel cannot be stopped by dilemmas.', {
    stop: true,
    when: { present: [{ anyOf: [{ icons: ['[tng]'], minCost: 4 }], count: 1 }] },
  }),
]);
