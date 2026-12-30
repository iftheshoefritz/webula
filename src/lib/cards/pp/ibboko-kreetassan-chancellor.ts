import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Ibboko Kreetassan Chancellor', [
  whenPlayed(
    'When you play this personnel, you may download a Ritual event or a Kreetassan personnel.',
    playDownload(
      'a Ritual event or a Kreetassan personnel',
      { types: ['event'], keywords: ['ritual'] },
      { types: ['personnel'], species: ['kreetassan'] },
    ),
  ),
]);
