import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';

export default defineCard('Rescue Captives', [
  // (#2548) "your opponents' brigs" is the one bot's brig (`botBrig`), which holds only the player's cards, the longest
  // held first; a game by hand has none, so the discard is of no card. The player discards 0 up to as many cards as
  // the brig holds, and as many of its cards go on the player's headquarters mission, the first by default.
  resolvedAs(
    "Discard any number of cards from hand to take an equal number of your personnel from your opponents' brigs and place them on your headquarters mission. Destroy this event.",
    [
      { kind: 'discard', of: { kind: 'fromHand', count: 0, upToSource: { kind: 'botBrig' } } },
      { kind: 'place', of: { kind: 'fromSource', source: { kind: 'botBrig' }, perPick: true }, to: { kind: 'headquarters' } },
    ],
  ),
]);
