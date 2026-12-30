import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Koroth High Cleric of Boreth', [
  whenPlayed('When you play this personnel, you may download {Kahless}.', playDownload('Kahless', titled('Kahless'))),
]);
