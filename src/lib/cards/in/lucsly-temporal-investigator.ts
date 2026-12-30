import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Lucsly Temporal Investigator', [
  whenPlayed('When you play this personnel, you may download {Dulmer}.', playDownload('Dulmer', titled('Dulmer'))),
]);
