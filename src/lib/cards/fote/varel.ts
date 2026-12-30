import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Varel', [
  whenPlayed(
    'When you play this personnel, you may download {Escaping Detection}.',
    playDownload('Escaping Detection', titled('Escaping Detection')),
  ),
]);
