import { discardFromHand, download, shuffle } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';
import { defineCard } from '../model';

export default defineCard('Regency 1 Alliance Flagship', [
  // (#2877) A "may" discard of an [AU] card, then a download of one Maneuver event for each mission of the player's
  // with the keyword Mirror, counted when the download runs. With no [AU] card in the hand the discard cannot be paid,
  // and a Skip of it runs no download.
  whenPlayed(
    'When you play this ship, you may discard an [AU] card from hand to download a Maneuver event for each Mirror mission you command.',
    {
      steps: [
        discardFromHand(1, true, [{ icons: ['[au]'] }]),
        download({ kind: 'perMission', each: 1, test: { keyword: 'mirror' } }, 'a Maneuver event for each Mirror mission', [
          { types: ['event'], keywords: ['maneuver'] },
        ]),
        shuffle(),
      ],
      text: 'You may discard an [AU] card from hand to download a Maneuver event for each Mirror mission you command.',
    },
  ),
]);
