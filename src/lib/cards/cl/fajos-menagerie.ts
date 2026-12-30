import { download, shuffle, drawPerCommanded } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard("Fajo's Menagerie", [
  // An interrupt's order (#2403), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). The
  // download goes into the hand, as every download of the table, then the shuffle; the draw counts the equipment the
  // player commands in play as it runs (the card selector `commanded`). The downloaded card, in the hand, is not one:
  // "You do not command cards which are in your deck, dilemma pile, hand, or discard pile" (Play and Draw Cards ›
  // Important Game Terms, p. 9). A Hand Weapon is a keyword.
  ordered({
    text: 'Download an equipment card, then draw a card for each non-Hand Weapon equipment you command.',
    cost: [],
    steps: [
      download(1, 'an equipment card', [{ types: ['equipment'] }]),
      shuffle(),
      drawPerCommanded([{ types: ['equipment'], notKeywords: ['hand weapon'] }]),
    ],
  }),
]);
