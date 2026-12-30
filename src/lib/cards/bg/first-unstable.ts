import { discardRandomFromHand, download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('First Unstable', [
  // (#2849) The random discard is a "may" cost with the download after it, as Pemberton's: a Skip of the discard runs
  // no download.
  whenPlayed('When you play this personnel, you may discard a random card from hand to download an event.', {
    steps: [{ ...discardRandomFromHand(), may: true }, download(1, 'an event', [{ types: ['event'] }]), shuffle()],
    text: 'You may discard a random card from hand to download an event.',
  }),
]);
