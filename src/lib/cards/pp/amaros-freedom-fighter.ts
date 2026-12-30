import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { download, shuffle } from '../../effectSteps';

export default defineCard('Amaros Freedom Fighter', [
  // (#2877) A "may" discard of any number of the hand's [Maq] cards, then a download of as many as it took
  // (`perDiscarded`); a Skip of the discard runs no download, and a discard of none downloads none. "Different titles":
  // "Two cards represent the same thing if they have the same card title" (Other Important Rules › Uniqueness, p. 13).
  whenPlayed(
    'When you play this personnel, you may discard any number of [Maq] cards from hand to download an equal number of cards. Those cards must have different titles and be events, interrupts or [Maq] ships.',
    {
      steps: [
        { kind: 'discard', of: { kind: 'fromHand', count: 0, test: [{ icons: ['[maq]'] }], anyNumber: true }, may: true },
        {
          ...download({ kind: 'perDiscarded' }, 'events, interrupts or [Maq] ships of different titles', [
            { types: ['event', 'interrupt'] },
            { types: ['ship'], icons: ['[maq]'] },
          ]),
          pick: { differentTitles: true },
        },
        shuffle(),
      ],
      text: 'You may discard any number of [Maq] cards from hand to download as many events, interrupts or [Maq] ships of different titles.',
    },
  ),
]);
