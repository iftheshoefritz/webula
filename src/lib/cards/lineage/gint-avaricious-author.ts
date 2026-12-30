import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Gint Avaricious Author', [
  // (#2876) Up to three, no two of one card title: "Two cards represent the same thing if they have the same card
  // title" (Other Important Rules › Uniqueness, p. 13). "Commodity events and/or Rule cards": an event with the keyword
  // Commodity, or any card with the keyword Rule.
  whenPlayed('When you play this personnel, you may download three different Commodity events and/or Rule cards.', {
    steps: [
      {
        ...download(3, 'three different Commodity events and/or Rule cards', [
          { types: ['event'], keywords: ['commodity'] },
          { keywords: ['rule'] },
        ]),
        pick: { differentTitles: true },
      },
      shuffle(),
    ],
    text: 'You may download three different Commodity events and/or Rule cards.',
  }),
]);
