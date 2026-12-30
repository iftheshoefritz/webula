import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Halb Daier Resistance Contact', [
  whenPlayed(
    'When you play this personnel, you may download {No Love For the Spoon Heads}.',
    playDownload('No Love For the Spoon Heads', titled('No Love For the Spoon Heads')),
  ),
]);
