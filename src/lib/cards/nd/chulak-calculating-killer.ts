import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard("Chu'lak Calculating Killer", [
  whenPlayed('When you play this personnel, you may download a Hand Weapon.', playDownload('a Hand Weapon', { keywords: ['hand weapon'] })),
]);
