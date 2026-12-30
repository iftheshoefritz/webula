import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard("O'Brien Founder Agent Provocateur", [
  whenPlayed(
    'When you play this personnel, you may download an Infiltration card.',
    playDownload('an Infiltration card', { keywords: ['infiltration'] }),
  ),
]);
