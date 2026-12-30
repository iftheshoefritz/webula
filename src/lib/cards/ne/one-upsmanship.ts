import { download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('One-Upsmanship', [
  // An interrupt's order (#2603), used from the hand: its use plays it, and the download puts "that card" back into
  // the draw deck, which the shuffle after it shuffles; the log names the card. "Each copy of that card your opponents
  // command" is not modelled: an opponent's cards in play are #2443.
  ordered({
    text: "Download a personnel or event, then shuffle that card and each copy of that card your opponents command into their owners' decks.",
    cost: [],
    steps: [
      { ...download(1, 'a personnel or event', [{ types: ['personnel'] }, { types: ['event'] }]), to: { kind: 'drawDeck' } },
      shuffle(),
    ],
  }),
]);
