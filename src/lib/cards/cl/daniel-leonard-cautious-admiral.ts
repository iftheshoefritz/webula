import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Daniel Leonard Cautious Admiral', [
  whenPlayed(
    'When you play this personnel, you may download a [SF] ship.',
    playDownload('a [SF] ship', { types: ['ship'], affiliations: ['starfleet'] }),
  ),
]);
