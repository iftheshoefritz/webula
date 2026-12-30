import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Benjamin Sisko Defiant Captain', [
  whenPlayed(
    'When you play this personnel, you may download a [DS9] ship.',
    playDownload('a [DS9] ship', { types: ['ship'], icons: ['[ds9]'] }),
  ),
]);
