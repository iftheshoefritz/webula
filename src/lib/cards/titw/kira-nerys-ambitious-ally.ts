import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Kira Nerys Ambitious Ally', [
  whenPlayed('When you play this personnel, you may download a ship.', playDownload('a ship', { types: ['ship'] })),
]);
