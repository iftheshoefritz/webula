import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Suran Ambitious Commander', [
  whenPlayed(
    'When you play this personnel, you may download a Maneuver card.',
    playDownload('a Maneuver card', { keywords: ['maneuver'] }),
  ),
]);
