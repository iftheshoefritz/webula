import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Hiren Romulan Praetor', [
  whenPlayed(
    'When you play this personnel, you may download {Prejudice and Politics}.',
    playDownload('Prejudice and Politics', titled('Prejudice and Politics')),
  ),
]);
