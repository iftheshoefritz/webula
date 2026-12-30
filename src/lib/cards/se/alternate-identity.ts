import { exchangePersonnelFromHand } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Alternate Identity', [
  // "Replace" (#2402) is the verb exchange (Glossary › replace, p. 19: "any effects that were about to happen to the
  // original card are transferred to the replacement"), a [Rom] personnel the player commands with a [Rom] personnel
  // of the hand, the replaced one to the discard pile, as The Crossing's. The order is used from the hand, and its
  // use plays the interrupt (Rulebook v4, 2. Execute Orders, p. 10: "This includes playing interrupts").
  ordered({
    text: 'Replace a [Rom] personnel you command with a [Rom] personnel from your hand. Place the personnel you replaced in your discard pile.',
    cost: [],
    steps: [exchangePersonnelFromHand({ affiliation: 'romulan', toDiscard: true })],
  }),
]);
