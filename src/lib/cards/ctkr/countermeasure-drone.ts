import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Countermeasure Drone', [
  whenPlayed(
    'When you play this personnel, you may download {Adapt}, {Ascertain}, {Neural Transceiver}, or {Reconfigure}.',
    playDownload('Adapt, Ascertain, Neural Transceiver, or Reconfigure', titled('Adapt', 'Ascertain', 'Neural Transceiver', 'Reconfigure')),
  ),
]);
