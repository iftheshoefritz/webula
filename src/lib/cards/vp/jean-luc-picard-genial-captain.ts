import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Jean-Luc Picard Genial Captain', [
  whenPlayed(
    'When you play this personnel, you may download {U.S.S. Enterprise-D}.',
    playDownload('U.S.S. Enterprise-D', titled('U.S.S. Enterprise-D')),
  ),
]);
