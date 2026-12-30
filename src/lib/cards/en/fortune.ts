import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Fortune', [
  whenPlayed(
    'When you play this ship, you may download a [NA] Archaeology personnel.',
    playDownload('a [NA] Archaeology personnel', { types: ['personnel'], affiliations: ['non-aligned'], skills: ['archaeology'] }),
  ),
]);
