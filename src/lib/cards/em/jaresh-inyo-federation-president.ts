import { download } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { LOSE_FIVE_TO_DOWNLOAD } from './shared';

export default defineCard('Jaresh-Inyo Federation President', [
  // "where each personnel could be played": only a personnel whose reporting rules admit Earth (`whereCouldBePlayed`).
  whenPlayed(
    'When you play this personnel, you may lose 5 points to download up to three [DS9] personnel, then place them on your [HQ] {Earth} where each personnel could be played.',
    {
      ...LOSE_FIVE_TO_DOWNLOAD({
        ...download(3, 'up to three [DS9] personnel', [{ types: ['personnel'], icons: ['[ds9]'] }]),
        to: { kind: 'headquarters', titled: 'Earth', whereCouldBePlayed: true },
      }),
      text: 'You may lose 5 points to download up to three [DS9] personnel, then place them on your [HQ] {Earth} where each personnel could be played.',
    },
  ),
]);
