import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Anthony Braxton Forward-thinking Recruiter', [
  whenPlayed(
    'When you play this personnel, you may download a [Fed] personnel.',
    playDownload('a [Fed] personnel', { types: ['personnel'], affiliations: ['federation'] }),
  ),
]);
