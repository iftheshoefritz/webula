import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Jadzia Dax Tongo Player', [
  whenPlayed(
    'When you play this personnel, you may download {Tongo: Confront}.',
    playDownload('Tongo: Confront', titled('Tongo: Confront')),
  ),
]);
