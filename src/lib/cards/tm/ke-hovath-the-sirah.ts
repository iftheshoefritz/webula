import { exchangeHandWithDiscard } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Ke Hovath The Sirah', [
  // (#3043) An exchange of two picks: the Orb goes from the hand to the discard pile, the personnel from the discard
  // pile into the hand (Glossary › exchange, p. 17). "Whenever you take a card from your discard pile, you must reveal
  // that card to all players" (Glossary › discarding, p. 17): the exchange's record names it.
  ordered({
    text: 'Exchange an Orb from hand with a [Baj] personnel in your discard pile. You may do this only once each turn.',
    cost: [],
    limit: ONCE_EACH_TURN,
    steps: [
      exchangeHandWithDiscard('an Orb', [{ keywords: ['orb'] }], 'a [Baj] personnel', [
        { types: ['personnel'], affiliations: ['bajoran'] },
      ]),
    ],
  }),
]);
