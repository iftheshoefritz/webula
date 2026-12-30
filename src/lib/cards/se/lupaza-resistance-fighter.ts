import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Lupaza Resistance Fighter', [
  whenPlayed(
    'When you play this personnel, you may download {Just Like Old Times}.',
    playDownload('Just Like Old Times', titled('Just Like Old Times')),
  ),
]);
