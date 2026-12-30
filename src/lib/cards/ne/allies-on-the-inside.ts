import { download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Allies on the Inside', [
  // An interrupt's order (#2603), used from the hand: its use plays it and removes it from the game, as Homeward
  // Bound's. The download goes into the hand and shuffles the deck (Play and Draw Cards › Important Game Terms, p. 9);
  // the discard after it, a stage of its own, takes as many cards as the printed cost of the downloaded personnel, the
  // player's pick, that personnel among them, or the whole hand when it holds fewer. With no download it takes none.
  ordered({
    text: "Download a Dissident personnel, then discard cards from hand equal to that personnel's cost. Remove this interrupt from the game.",
    cost: [],
    removeFromGame: true,
    steps: [
      download(1, 'a Dissident personnel', [{ types: ['personnel'], keywords: ['dissident'] }]),
      shuffle(),
      { kind: 'discard', of: { kind: 'fromHand', count: 0, byDownloadedCost: true } },
    ],
  }),
]);
