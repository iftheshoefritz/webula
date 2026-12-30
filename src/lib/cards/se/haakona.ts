import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Haakona', [
  whenPlayed(
    'When you play this ship, you may download {Engage Cloak} or a Pursuit card.',
    playDownload('Engage Cloak or a Pursuit card', titled('Engage Cloak'), { keywords: ['pursuit'] }),
  ),
]);
