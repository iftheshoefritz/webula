import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Furel Resistance Fighter', [
  whenPlayed(
    'When you play this personnel, you may download {Resistance Tactics}.',
    playDownload('Resistance Tactics', titled('Resistance Tactics')),
  ),
]);
