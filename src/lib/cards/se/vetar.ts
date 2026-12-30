import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Vetar', [
  whenPlayed('When you play this ship, you may download a Pursuit card.', playDownload('a Pursuit card', { keywords: ['pursuit'] })),
]);
