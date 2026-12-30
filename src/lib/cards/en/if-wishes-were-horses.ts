import { defineCard } from '../model';
import { download, shuffle, discardRandomFromHand } from '../../effectSteps';
import { ordered } from '../effectAbilities';

export default defineCard('If Wishes Were Horses', [
  // An interrupt's order (#2603), used from the hand. The discard before "to" is the cost (Glossary › actions, p. 15),
  // never the interrupt itself. The random discard is of the hand after the download, the downloaded event among its
  // cards, rolled by the page as Disruptive Presence's (Glossary › selections, p. 19).
  ordered({
    text: 'Discard a card from hand to download an event, then discard a random card from hand.',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [download(1, 'an event', [{ types: ['event'] }]), shuffle(), discardRandomFromHand()],
  }),
]);
