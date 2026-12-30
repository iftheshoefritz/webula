import { discardFromHand, fromDiscardToHand } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard("Nu'Daq Tenacious Rival", [
  // (#2903) The discard before "to" is the cost (Glossary › actions, p. 15), a "may" step with the take after it, as
  // Pemberton's: a Skip of the discard takes nothing. The discarded card is in the discard pile when the take runs, so
  // it may be the card taken, as A Long Road's. The take shows the card (Glossary › discarding, p. 17).
  whenPlayed('When you play this personnel, you may discard a card from hand to take a card from your discard pile into hand.', {
    steps: [discardFromHand(1, true), fromDiscardToHand(1, 'card', [{}])],
    text: 'You may discard a card from hand to take a card from your discard pile into hand.',
  }),
]);
