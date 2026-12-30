import { defineCard } from '../model';
import { discardFromHand, download, shuffle } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Logan Black', [
  // (#2848) The discard is a "may" cost with the download after it, as Pemberton's: a Skip of the discard runs no
  // download. "Choose one: download X or download Y" is one download whose tests are OR-ed. [SF] is an affiliation, not an icon (#2739).
  whenPlayed(
    'When you play this personnel you may discard a card from hand to choose one: download a Maneuver card or download an [AU][SF] ship.',
    {
      steps: [
        discardFromHand(1, true),
        download(1, 'a Maneuver card or an [AU][SF] ship', [
          { keywords: ['maneuver'] },
          { types: ['ship'], icons: ['[au]'], affiliations: ['starfleet'] },
        ]),
        shuffle(),
      ],
      text: 'You may discard a card from hand to download a Maneuver card or an [AU][SF] ship.',
    },
  ),
]);
