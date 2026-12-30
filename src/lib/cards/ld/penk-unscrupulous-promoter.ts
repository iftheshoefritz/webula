import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Penk Unscrupulous Promoter', [
  whenPlayed(
    'When you play this personnel, you may download a Tsunkatse card.',
    playDownload('a Tsunkatse card', { keywords: ['tsunkatse'] }),
  ),
]);
