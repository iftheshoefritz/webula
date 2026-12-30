import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Madred Calculating Captor', [
  whenPlayed(
    'When you play this personnel, you may download a Punishment card.',
    playDownload('a Punishment card', { keywords: ['punishment'] }),
  ),
]);
