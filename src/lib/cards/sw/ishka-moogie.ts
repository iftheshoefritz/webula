import { exchangeTopForBeneath } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Ishka Moogie', [
  // (#3042, 18a-1 of #2834) "Examine" lets the player see the top card (Glossary › examine, p. 17), so the panel shows it
  // beside the cards beneath Ferenginar. The verb exchange (Glossary › exchange, p. 17): the top card goes beneath
  // Ferenginar, the picked card on top of the deck. With no Ferenginar, nothing beneath it or an empty deck, the order
  // has no effect (Glossary › actions › Effects, p. 15).
  ordered({
    text: 'Examine the top card of your deck and exchange it with a card beneath your {Ferenginar}.',
    cost: [],
    steps: [exchangeTopForBeneath('Ferenginar')],
  }),
]);
