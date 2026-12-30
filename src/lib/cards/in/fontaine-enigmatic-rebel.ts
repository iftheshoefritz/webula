import { defineCard } from '../model';
import { downloadSteps } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Fontaine Enigmatic Rebel', [
  whenPlayed('When you play this personnel, you may download up to two non-Artifact Hand Weapons.', {
    steps: downloadSteps(2, 'non-Artifact Hand Weapons', [{ keywords: ['hand weapon'], notKeywords: ['artifact'] }]),
    text: 'You may download up to two non-Artifact Hand Weapons.',
  }),
]);
