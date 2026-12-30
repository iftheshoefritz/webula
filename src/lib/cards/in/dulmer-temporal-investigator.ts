import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Dulmer Temporal Investigator', [
  whenPlayed('When you play this personnel, you may download {Lucsly}.', playDownload('Lucsly', titled('Lucsly'))),
]);
