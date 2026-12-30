import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Toral Arrogant Child', [
  whenPlayed(
    'When you play this personnel, you may download a Treachery Klingon.',
    playDownload('a Treachery Klingon', { species: ['klingon'], skills: ['treachery'] }),
  ),
]);
