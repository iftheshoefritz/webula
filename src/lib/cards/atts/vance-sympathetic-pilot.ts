import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Vance Sympathetic Pilot', [
  whenPlayed(
    'When you play this personnel, you may download {Not Easily Taken}.',
    playDownload('Not Easily Taken', titled('Not Easily Taken')),
  ),
]);
