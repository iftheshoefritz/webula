import { defineCard } from '../model';
import { downloadSteps, nonHeadquartersRequire } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Jean-Luc Picard Vintner', [
  // "When you play this personnel, if each of your non-headquarters missions requires Biology, you may download up
  // to three [TNG] personnel."
  whenPlayed(
    'When you play this personnel, if each of your non-headquarters missions requires Biology, you may download up to three [TNG] personnel.',
    {
      steps: downloadSteps(3, 'up to three [TNG] personnel', [{ types: ['personnel'], icons: ['[tng]'] }]),
      condition: nonHeadquartersRequire('Biology'),
      text: 'You may download up to three [TNG] personnel.',
    },
  ),
]);
