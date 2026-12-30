import { fromDiscardToHand } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard("Ranjen Koral Student of B'hala", [
  // (#2903) The take shows the card: "Whenever you take a card from your discard pile, you must reveal that card to all
  // players" (Glossary › discarding, p. 17). "You may": the take has a Skip, which takes nothing.
  whenPlayed('When you play this personnel, you may take a card from your discard pile into hand.', {
    steps: [{ ...fromDiscardToHand(1, 'card', [{}]), may: true }],
    text: 'You may take a card from your discard pile into hand.',
  }),
]);
