import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Gowron Leader of the High Council', [
  whenPlayed(
    'When you play this personnel, you may download an Honor Klingon.',
    playDownload('an Honor Klingon', { species: ['klingon'], skills: ['honor'] }),
  ),
]);
