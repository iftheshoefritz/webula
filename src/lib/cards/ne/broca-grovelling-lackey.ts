import { downloadCopyOfRevealed, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Broca Grovelling Lackey', [
  // (#2665) The cost discards a card from hand, then reveals an event from hand, which stays there: "after you reveal a
  // card, it returns to the location it was revealed from" (Glossary › reveal, p. 19). The download takes a copy of
  // that event, a card of its card title (Other Important Rules › Uniqueness, p. 13: "Two cards represent the same
  // thing if they have the same card title"), into the hand, and shuffles the deck (Play and Draw Cards › Important
  // Game Terms, p. 9).
  ordered({
    text: 'Discard a card from hand and reveal an event from hand to download a copy of that event. You may do this only once each turn.',
    cost: [
      { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
      { kind: 'reveal', of: { kind: 'fromHand', count: 1, test: [{ types: ['event'] }], text: 'an event' } },
    ],
    limit: ONCE_EACH_TURN,
    steps: [downloadCopyOfRevealed('a copy of that event', [{ types: ['event'] }]), shuffle()],
  }),
]);
