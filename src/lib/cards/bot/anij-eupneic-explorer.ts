import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Anij Eupneic Explorer', [
  whenPlayed(
    'When you play this personnel, you may download {Heightened Perception}.',
    playDownload('Heightened Perception', titled('Heightened Perception')),
  ),
]);
