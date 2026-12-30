import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Kor Dahar Master', [
  whenPlayed(
    'When you play this personnel, you may download {Jadzia Dax}, {Kang}, or {Koloth}.',
    playDownload('Jadzia Dax, Kang, or Koloth', titled('Jadzia Dax', 'Kang', 'Koloth')),
  ),
]);
