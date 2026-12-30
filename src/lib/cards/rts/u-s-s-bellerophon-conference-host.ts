import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('U.S.S. Bellerophon Conference Host', [
  // (#2909) A place of the hand aboard the played ship, 0 or 1 [DS9] personnel with Diplomacy, as U.S.S. Voyager Home
  // Away From Home's. A place is no play (Glossary › play and place, p. 18), so no cost is paid.
  whenPlayed('When you play this ship, you may place a [DS9] Diplomacy personnel from your hand aboard this ship.', {
    steps: [
      {
        kind: 'place',
        of: {
          kind: 'fromHand',
          count: 1,
          upTo: true,
          test: [{ types: ['personnel'], icons: ['[ds9]'], skills: ['diplomacy'] }],
          text: 'a [DS9] Diplomacy personnel',
        },
        to: { kind: 'aboardThis' },
      },
    ],
    text: 'You may place a [DS9] Diplomacy personnel from your hand aboard this ship.',
  }),
]);
