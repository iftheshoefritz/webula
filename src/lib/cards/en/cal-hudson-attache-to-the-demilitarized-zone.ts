import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Cal Hudson Attache to the Demilitarized Zone', [
  whenPlayed(
    'When you play this personnel, you may download a [Maq] ship.',
    playDownload('a [Maq] ship', { types: ['ship'], icons: ['[maq]'] }),
  ),
]);
