import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Opaka Kai of Bajor', [
  // "When you play this personnel (or ship), you may download <a test>."
  whenPlayed(
    'When you play this personnel, you may download a [Baj] personnel.',
    playDownload('a [Baj] personnel', { types: ['personnel'], affiliations: ['bajoran'] }),
  ),
]);
