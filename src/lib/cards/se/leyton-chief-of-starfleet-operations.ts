import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Leyton Chief of Starfleet Operations', [
  whenPlayed(
    'When you play this personnel, you may download an [E] ship.',
    playDownload('an [E] ship', { types: ['ship'], icons: ['[e]'] }),
  ),
]);
