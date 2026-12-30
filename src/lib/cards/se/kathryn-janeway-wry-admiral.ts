import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Kathryn Janeway Wry Admiral', [
  whenPlayed('When you play this personnel, you may download {How Would You Like a Trip to Romulus?}', {
    ...playDownload('How Would You Like a Trip to Romulus?', titled('How Would You Like a Trip to Romulus?')),
    text: 'You may download How Would You Like a Trip to Romulus?',
  }),
]);
